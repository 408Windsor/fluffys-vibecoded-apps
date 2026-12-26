/**
 * Online3DViewer Export Engine Bridge for Parametric Part Studio
 * Uses vendored MIT-licensed exporters from kovacsv/Online3DViewer (../vendor/o3dv/).
 */
import * as THREE from 'three';
import { Model } from '../vendor/o3dv/model/model.js';
import { Mesh } from '../vendor/o3dv/model/mesh.js';
import { Triangle } from '../vendor/o3dv/model/triangle.js';
import { PhysicalMaterial } from '../vendor/o3dv/model/material.js';
import { RGBColor } from '../vendor/o3dv/model/color.js';
import { Unit } from '../vendor/o3dv/model/unit.js';
import { Coord3D } from '../vendor/o3dv/geometry/coord3d.js';
import { Coord2D } from '../vendor/o3dv/geometry/coord2d.js';
import { ExporterModel, ExporterSettings } from '../vendor/o3dv/export/exportermodel.js';
import { ExporterStl } from '../vendor/o3dv/export/exporterstl.js';
import { ExporterObj } from '../vendor/o3dv/export/exporterobj.js';
import { ExporterPly } from '../vendor/o3dv/export/exporterply.js';
import { ExporterOff } from '../vendor/o3dv/export/exporteroff.js';
import { ExporterGltf } from '../vendor/o3dv/export/exportergltf.js';
import { ExporterBim } from '../vendor/o3dv/export/exporterbim.js';
import { FileFormat } from '../vendor/o3dv/io/fileutils.js';
import { ArrayBufferToUtf8String, Utf8StringToArrayBuffer } from '../vendor/o3dv/io/bufferutils.js';
import {
  applyShadeSmoothAndEdgeSplit,
  buildMeshAdjacencyCache
} from './meshModifier.js';

export const EXPORT_FORMATS = [
  { id: 'stl_bin', label: 'STL (Binary)', ext: 'stl', bundled: false, format: FileFormat.Binary, mime: 'application/octet-stream', desc: 'Single watertight mesh — best for 3D printing slicers (Prusa, Orca, Bambu, Cura).' },
  { id: 'stl_txt', label: 'STL (ASCII)', ext: 'stl', bundled: false, format: FileFormat.Text, mime: 'text/plain', desc: 'Single human-readable text STL for inspection or legacy CAD tools.' },
  { id: 'glb', label: 'GLB (Binary glTF 2.0)', ext: 'glb', bundled: false, format: FileFormat.Binary, mime: 'model/gltf-binary', desc: 'Single self-contained file with embedded PBR materials — no companion file needed.' },
  { id: 'gltf', label: 'glTF 2.0 (ZIP: .gltf + .bin)', ext: 'gltf', bundled: true, format: FileFormat.Text, mime: 'application/zip', desc: 'Standard PBR interchange packaged as one ZIP containing both .gltf and .bin files.' },
  { id: 'obj', label: 'OBJ + MTL (ZIP: .obj + .mtl)', ext: 'obj', bundled: true, format: FileFormat.Text, mime: 'application/zip', desc: 'Universal Wavefront geometry packaged as one ZIP containing both .obj and .mtl files.' },
  { id: 'ply_bin', label: 'PLY (Binary)', ext: 'ply', bundled: false, format: FileFormat.Binary, mime: 'application/octet-stream', desc: 'Compact single-file Polygon File Format for scanning and mesh analysis.' },
  { id: 'ply_txt', label: 'PLY (ASCII)', ext: 'ply', bundled: false, format: FileFormat.Text, mime: 'text/plain', desc: 'Human-readable single-file Polygon File Format.' },
  { id: 'off', label: 'OFF (ASCII)', ext: 'off', bundled: false, format: FileFormat.Text, mime: 'text/plain', desc: 'Single-file Object File Format vertex/face list.' },
  { id: 'bim', label: 'BIM (JSON)', ext: 'bim', bundled: false, format: FileFormat.Text, mime: 'application/json', desc: 'Single self-contained DotBIM JSON file — no companion file needed.' }
];

const SCALE_MAP = {
  mm: { factor: 1.0, o3dvUnit: Unit.Millimeter, label: 'mm (1×)' },
  in: { factor: 1.0 / 25.4, o3dvUnit: Unit.Inch, label: 'in (÷25.4)' },
  m: { factor: 0.001, o3dvUnit: Unit.Meter, label: 'm (÷1000)' }
};

function sanitizeSlug(raw) {
  return (raw || 'parametric_part').replace(/[^a-z0-9_\-]+/gi, '_').replace(/^_+|_+$/g, '') || 'parametric_part';
}

function createExporterById(id) {
  switch (id) {
    case 'stl_bin':
    case 'stl_txt':
      return new ExporterStl();
    case 'obj':
      return new ExporterObj();
    case 'ply_bin':
    case 'ply_txt':
      return new ExporterPly();
    case 'off':
      return new ExporterOff();
    case 'glb':
    case 'gltf':
      return new ExporterGltf();
    case 'bim':
      return new ExporterBim();
    default:
      return new ExporterStl();
  }
}

function getMimeForFileName(fileName) {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.zip')) return 'application/zip';
  if (lower.endsWith('.stl')) return 'application/octet-stream';
  if (lower.endsWith('.glb')) return 'model/gltf-binary';
  if (lower.endsWith('.gltf')) return 'model/gltf+json';
  if (lower.endsWith('.bin')) return 'application/octet-stream';
  if (lower.endsWith('.json') || lower.endsWith('.bim')) return 'application/json';
  return 'text/plain';
}

function threeColorToRgb(color) {
  if (!color) return new RGBColor(210, 214, 220);
  const srgb = color.clone();
  if (typeof srgb.convertLinearToSRGB === 'function') srgb.convertLinearToSRGB();
  return new RGBColor(
    Math.max(0, Math.min(255, Math.round(srgb.r * 255))),
    Math.max(0, Math.min(255, Math.round(srgb.g * 255))),
    Math.max(0, Math.min(255, Math.round(srgb.b * 255)))
  );
}

/* Minimal zero-dependency STORE-mode ZIP builder (CRC-32 + standard ZIP headers) */
const CRC32_TABLE = (() => {
  const tbl = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    tbl[i] = c >>> 0;
  }
  return tbl;
})();

function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC32_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function buildZipBytes(fileEntries) {
  const enc = new TextEncoder();
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const entry of fileEntries) {
    const nameBytes = enc.encode(entry.name);
    const data = entry.content instanceof Uint8Array ? entry.content : new Uint8Array(entry.content);
    const crc = crc32(data);
    const size = data.length;

    const lfh = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(lfh.buffer);
    lv.setUint32(0, 0x04034b50, true); // Local file header signature
    lv.setUint16(4, 20, true);         // Version needed (2.0)
    lv.setUint16(6, 0x0800, true);     // UTF-8 filename flag
    lv.setUint16(8, 0, true);          // Compression method: STORE
    lv.setUint16(10, 0, true);         // Mod time
    lv.setUint16(12, 0x5421, true);    // Mod date
    lv.setUint32(14, crc, true);
    lv.setUint32(18, size, true);
    lv.setUint32(22, size, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    lfh.set(nameBytes, 30);

    localParts.push(lfh, data);

    const cdh = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(cdh.buffer);
    cv.setUint32(0, 0x02014b50, true); // Central directory header signature
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0x5421, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, size, true);
    cv.setUint32(24, size, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    cdh.set(nameBytes, 46);

    centralParts.push(cdh);
    offset += lfh.length + size;
  }

  let cdSize = 0;
  for (const p of centralParts) cdSize += p.length;

  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true); // End of central directory
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, fileEntries.length, true);
  ev.setUint16(10, fileEntries.length, true);
  ev.setUint32(12, cdSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const totalLen = offset + cdSize + eocd.length;
  const out = new Uint8Array(totalLen);
  let cursor = 0;
  for (const p of localParts) { out.set(p, cursor); cursor += p.length; }
  for (const p of centralParts) { out.set(p, cursor); cursor += p.length; }
  out.set(eocd, cursor);
  return out;
}

/**
 * Convert a Three.js Group (Y-up, mm) into a single named Online3DViewer Mesh
 * (matching the exported filename slug while preserving per-triangle materials).
 * Uses right-handed +90° X rotation (x, -z, y) for Z-up so outward CCW winding is preserved.
 */
export function convertThreeGroupToO3dvModel(group, options = {}) {
  const upAxis = options.upAxis === 'y' ? 'y' : 'z';
  const scaleCfg = SCALE_MAP[options.scaleUnit] || SCALE_MAP.mm;
  const scale = scaleCfg.factor;
  const applyEdgeSplit = Boolean(options.edgeSplit);
  const splitAngleDeg = Number.isFinite(options.splitAngleDeg) ? options.splitAngleDeg : 30;
  const bodyName = sanitizeSlug(options.bodyName || options.filenameSlug || options.modelName);
  const keepSeparateBodies = Boolean(options.keepSeparateBodies);
  const bodyFilter = options.bodyFilter && options.bodyFilter !== 'all' ? options.bodyFilter : null;

  group.updateMatrixWorld(true);

  const model = new Model();
  model.SetUnit(scaleCfg.o3dvUnit);
  model.SetName(bodyName);
  model.GetRootNode().SetName(bodyName);

  const meshesByKey = new Map();
  const getTargetMesh = (key) => {
    if (!meshesByKey.has(key)) {
      const m = new Mesh();
      m.SetName(key === '__single__' ? bodyName : `${bodyName}_${sanitizeSlug(key)}`);
      meshesByKey.set(key, m);
    }
    return meshesByKey.get(key);
  };

  const matCache = new Map();
  let totalTriangles = 0;
  let totalVertices = 0;
  let sourceMeshCount = 0;

  const getOrAddMaterial = (threeMat) => {
    const colorHex = threeMat?.color ? threeMat.color.getHexString() : 'd2d6dc';
    const metalness = typeof threeMat?.metalness === 'number' ? threeMat.metalness : 0.0;
    const roughness = typeof threeMat?.roughness === 'number' ? threeMat.roughness : 0.5;
    const opacity = typeof threeMat?.opacity === 'number' ? threeMat.opacity : 1.0;
    const matKey = `${colorHex}|${metalness.toFixed(3)}|${roughness.toFixed(3)}|${opacity.toFixed(3)}`;
    if (matCache.has(matKey)) return matCache.get(matKey);

    const o3dvMat = new PhysicalMaterial();
    o3dvMat.name = matCache.size === 0 ? `${bodyName}_body` : `${bodyName}_accent_${matCache.size}`;
    o3dvMat.color = threeColorToRgb(threeMat?.color);
    o3dvMat.metalness = metalness;
    o3dvMat.roughness = roughness;
    o3dvMat.opacity = opacity;
    o3dvMat.transparent = opacity < 0.999;

    const idx = model.AddMaterial(o3dvMat);
    matCache.set(matKey, idx);
    return idx;
  };

  const vTmp = new THREE.Vector3();
  const nTmp = new THREE.Vector3();
  const toExportSpace = (vec, isNormal = false) => {
    const s = isNormal ? 1.0 : scale;
    if (upAxis === 'z') {
      // Proper right-handed +90° X rotation: (x, y, z) -> (x, -z, y)
      return new Coord3D(vec.x * s, -vec.z * s, vec.y * s);
    }
    return new Coord3D(vec.x * s, vec.y * s, vec.z * s);
  };

  // Pre-collect triangles so every vertex has consistent normal/UV attributes inside the single merged mesh
  const pendingMeshes = [];
  let hasAnyNormals = false;
  let hasAnyUvs = false;

  group.traverse((obj) => {
    if (!obj.isMesh || obj.name === 'CutawayBoreHighlight') return;
    if (bodyFilter && obj.userData?.bodyName !== bodyFilter) return;
    const srcGeom = obj.geometry;
    if (!srcGeom || !srcGeom.getAttribute('position')) return;

    let workGeom = srcGeom;
    let disposeWork = false;
    if (applyEdgeSplit) {
      const cloned = srcGeom.clone();
      const { geometry: splitGeom, cache } = buildMeshAdjacencyCache(cloned);
      if (splitGeom !== cloned) cloned.dispose();
      applyShadeSmoothAndEdgeSplit(cache, { shadeSmooth: true, edgeSplit: true, splitAngleDeg });
      workGeom = splitGeom;
      disposeWork = true;
    } else if (srcGeom.index === null) {
      const cloned = srcGeom.clone();
      const { geometry: smoothGeom, cache } = buildMeshAdjacencyCache(cloned);
      if (smoothGeom !== cloned) cloned.dispose();
      applyShadeSmoothAndEdgeSplit(cache, { shadeSmooth: true, edgeSplit: false, splitAngleDeg });
      workGeom = smoothGeom;
      disposeWork = true;
    } else if (!srcGeom.getAttribute('normal')) {
      workGeom = srcGeom.clone();
      workGeom.computeVertexNormals();
      disposeWork = true;
    }

    if (workGeom.getAttribute('normal')) hasAnyNormals = true;
    if (workGeom.getAttribute('uv')) hasAnyUvs = true;
    pendingMeshes.push({ obj, workGeom, disposeWork });
  });

  for (const { obj, workGeom, disposeWork } of pendingMeshes) {
    const posAttr = workGeom.getAttribute('position');
    const normAttr = workGeom.getAttribute('normal');
    const uvAttr = workGeom.getAttribute('uv');
    const idxAttr = workGeom.getIndex();
    const matIdx = getOrAddMaterial(Array.isArray(obj.material) ? obj.material[0] : obj.material);
    const matWorld = obj.matrixWorld;
    const targetKey = keepSeparateBodies && obj.userData?.bodyName ? obj.userData.bodyName : '__single__';
    const targetMesh = getTargetMesh(targetKey);

    const vOffset = targetMesh.VertexCount();
    const vertCount = posAttr.count;
    for (let i = 0; i < vertCount; i++) {
      vTmp.fromBufferAttribute(posAttr, i).applyMatrix4(matWorld);
      targetMesh.AddVertex(toExportSpace(vTmp, false));
      if (hasAnyNormals) {
        if (normAttr) {
          nTmp.fromBufferAttribute(normAttr, i).transformDirection(matWorld);
          if (nTmp.lengthSq() > 1e-10) nTmp.normalize();
          targetMesh.AddNormal(toExportSpace(nTmp, true));
        } else {
          targetMesh.AddNormal(new Coord3D(0, 0, 1));
        }
      }
      if (hasAnyUvs) {
        targetMesh.AddTextureUV(uvAttr ? new Coord2D(uvAttr.getX(i), uvAttr.getY(i)) : new Coord2D(0, 0));
      }
    }

    const triIndexCount = idxAttr ? idxAttr.count : vertCount;
    const meshTriCount = Math.floor(triIndexCount / 3);
    for (let t = 0; t < meshTriCount; t++) {
      const i0 = vOffset + (idxAttr ? idxAttr.getX(t * 3) : t * 3);
      const i1 = vOffset + (idxAttr ? idxAttr.getX(t * 3 + 1) : t * 3 + 1);
      const i2 = vOffset + (idxAttr ? idxAttr.getX(t * 3 + 2) : t * 3 + 2);
      const tri = new Triangle(i0, i1, i2);
      if (hasAnyNormals) tri.SetNormals(i0, i1, i2);
      if (hasAnyUvs) tri.SetTextureUVs(i0, i1, i2);
      tri.SetMaterial(matIdx);
      targetMesh.AddTriangle(tri);
    }

    sourceMeshCount += 1;
    totalVertices += vertCount;
    totalTriangles += meshTriCount;
    if (disposeWork) workGeom.dispose();
  }

  for (const m of meshesByKey.values()) {
    model.AddMeshToRootNode(m);
  }
  const meshCount = meshesByKey.size;
  return {
    model,
    stats: {
      meshes: meshCount,
      sourceMeshes: sourceMeshCount,
      vertices: totalVertices,
      triangles: totalTriangles,
      bodyName,
      bodyNames: Array.from(meshesByKey.values()).map((m) => m.GetName())
    }
  };
}

/**
 * Run an Online3DViewer exporter and return a single download-ready entry.
 * Multi-file formats (OBJ+MTL, glTF+.bin) are automatically bundled into a single .zip
 * so companion files always download reliably together in every browser.
 */
export function runO3dvExport(group, options = {}) {
  const formatMeta = EXPORT_FORMATS.find((f) => f.id === options.formatId) || EXPORT_FORMATS[0];
  const slug = sanitizeSlug(options.filenameSlug);
  const { model, stats } = convertThreeGroupToO3dvModel(group, { ...options, bodyName: slug });

  return new Promise((resolve, reject) => {
    const exporter = createExporterById(formatMeta.id);
    const exporterModel = new ExporterModel(model, new ExporterSettings());
    exporter.Export(exporterModel, formatMeta.format, (exportedFiles) => {
      if (!exportedFiles || exportedFiles.length === 0) {
        reject(new Error('Online3DViewer exporter returned no files.'));
        return;
      }

      const rawFiles = exportedFiles.map((ef) => {
        const origName = ef.GetName();
        const dotIdx = origName.lastIndexOf('.');
        const ext = dotIdx >= 0 ? origName.slice(dotIdx) : `.${formatMeta.ext}`;
        const renamed = `${slug}${ext}`;
        let content = ef.GetBufferContent();

        if (origName === 'model.obj') {
          const txt = ArrayBufferToUtf8String(content).replace(/mtllib\s+model\.mtl/g, `mtllib ${slug}.mtl`);
          content = Utf8StringToArrayBuffer(txt);
        } else if (origName === 'model.gltf') {
          const txt = ArrayBufferToUtf8String(content).replace(/"model\.bin"/g, `"${slug}.bin"`);
          content = Utf8StringToArrayBuffer(txt);
        }

        return {
          name: renamed,
          content: new Uint8Array(content),
          mimeType: getMimeForFileName(renamed)
        };
      });

      if (rawFiles.length > 1) {
        const zipBytes = buildZipBytes(rawFiles);
        resolve({
          files: [{ name: `${slug}.zip`, content: zipBytes, mimeType: 'application/zip' }],
          bundledNames: rawFiles.map((f) => f.name),
          stats,
          formatMeta
        });
      } else {
        resolve({
          files: rawFiles,
          bundledNames: rawFiles.map((f) => f.name),
          stats,
          formatMeta
        });
      }
    });
  });
}

export function getExportFileNames(formatId, filenameSlug) {
  const slug = sanitizeSlug(filenameSlug);
  if (formatId === 'obj') return [`${slug}.zip (.obj + .mtl)`];
  if (formatId === 'gltf') return [`${slug}.zip (.gltf + .bin)`];
  const meta = EXPORT_FORMATS.find((f) => f.id === formatId) || EXPORT_FORMATS[0];
  return [`${slug}.${meta.ext}`];
}
