(function () {
  'use strict';

  const CATEGORIES = [
    {
      id: 'length',
      name: 'Length',
      defaultFrom: 'in',
      defaultTo: 'mm',
      defaultValue: '',
      quickEquivalents: ['mm', 'cm', 'm', 'mil', 'in', 'ft'],
      units: [
        { id: 'angstrom', label: 'Angstroms', shortLabel: 'Angstrom', symbol: 'Å', toBase: 1e-10 },
        { id: 'nm', label: 'Nanometers', shortLabel: 'Nanometer', symbol: 'nm', toBase: 1e-9 },
        { id: 'um', label: 'Microns', shortLabel: 'Micron', symbol: 'µm', toBase: 1e-6 },
        { id: 'mil', label: 'Mils (thou)', shortLabel: 'Mil', symbol: 'mil', toBase: 0.0000254 },
        { id: 'mm', label: 'Millimeters', shortLabel: 'Millimeter', symbol: 'mm', toBase: 0.001 },
        { id: 'cm', label: 'Centimeters', shortLabel: 'Centimeter', symbol: 'cm', toBase: 0.01 },
        { id: 'm', label: 'Meters', shortLabel: 'Meter', symbol: 'm', toBase: 1 },
        { id: 'km', label: 'Kilometers', shortLabel: 'Kilometer', symbol: 'km', toBase: 1000 },
        { id: 'in', label: 'Inches', shortLabel: 'Inch', symbol: 'in', toBase: 0.0254 },
        { id: 'ft', label: 'Feet', shortLabel: 'Foot', symbol: 'ft', toBase: 0.3048 },
        { id: 'yd', label: 'Yards', shortLabel: 'Yard', symbol: 'yd', toBase: 0.9144 },
        { id: 'mi', label: 'Miles', shortLabel: 'Mile', symbol: 'mi', toBase: 1609.344 },
        { id: 'nmi', label: 'Nautical miles', shortLabel: 'Nautical mile', symbol: 'nmi', toBase: 1852 },
      ],
    },
    {
      id: 'mass',
      name: 'Weight / Mass',
      defaultFrom: 'lb',
      defaultTo: 'kg',
      defaultValue: '',
      quickEquivalents: ['g', 'kg', 'oz', 'lb', 'st', 't'],
      units: [
        { id: 'mg', label: 'Milligrams', shortLabel: 'Milligram', symbol: 'mg', toBase: 1e-6 },
        { id: 'g', label: 'Grams', shortLabel: 'Gram', symbol: 'g', toBase: 0.001 },
        { id: 'kg', label: 'Kilograms', shortLabel: 'Kilogram', symbol: 'kg', toBase: 1 },
        { id: 't', label: 'Metric tons', shortLabel: 'Metric ton', symbol: 't', toBase: 1000 },
        { id: 'oz', label: 'Ounces', shortLabel: 'Ounce', symbol: 'oz', toBase: 0.028349523125 },
        { id: 'lb', label: 'Pounds', shortLabel: 'Pound', symbol: 'lb', toBase: 0.45359237 },
        { id: 'st', label: 'Stone', shortLabel: 'Stone', symbol: 'st', toBase: 6.35029318 },
        { id: 'us_ton', label: 'US tons', shortLabel: 'US ton', symbol: 'ton (US)', toBase: 907.18474 },
        { id: 'uk_ton', label: 'UK tons', shortLabel: 'UK ton', symbol: 'ton (UK)', toBase: 1016.0469088 },
      ],
    },
    {
      id: 'volume',
      name: 'Volume',
      defaultFrom: 'gal_us',
      defaultTo: 'l',
      defaultValue: '',
      quickEquivalents: ['ml', 'l', 'fl_oz_us', 'cup_us', 'qt_us', 'gal_uk'],
      units: [
        { id: 'ml', label: 'Milliliters', shortLabel: 'Milliliter', symbol: 'mL', toBase: 0.001 },
        { id: 'cc', label: 'Centimeters³ (cc)', shortLabel: 'cc', symbol: 'cc', toBase: 0.001 },
        { id: 'l', label: 'Liters', shortLabel: 'Liter', symbol: 'L', toBase: 1 },
        { id: 'tsp_us', label: 'Teaspoons (US)', shortLabel: 'Teaspoon (US)', symbol: 'tsp', toBase: 0.00492892159375 },
        { id: 'tbsp_us', label: 'Tablespoons (US)', shortLabel: 'Tablespoon (US)', symbol: 'tbsp', toBase: 0.01478676478125 },
        { id: 'fl_oz_us', label: 'Fluid ounces (US)', shortLabel: 'fl oz (US)', symbol: 'fl oz (US)', toBase: 0.0295735295625 },
        { id: 'fl_oz_uk', label: 'Fluid ounces (UK)', shortLabel: 'fl oz (UK)', symbol: 'fl oz (UK)', toBase: 0.0284130625 },
        { id: 'cup_us', label: 'Cups (US)', shortLabel: 'Cup (US)', symbol: 'cup', toBase: 0.2365882365 },
        { id: 'pt_us', label: 'Pints (US)', shortLabel: 'Pint (US)', symbol: 'pt', toBase: 0.473176473 },
        { id: 'qt_us', label: 'Quarts (US)', shortLabel: 'Quart (US)', symbol: 'qt', toBase: 0.946352946 },
        { id: 'gal_us', label: 'Gallons (US)', shortLabel: 'Gallon (US)', symbol: 'gal (US)', toBase: 3.785411784 },
        { id: 'gal_uk', label: 'Gallons (UK)', shortLabel: 'Gallon (UK)', symbol: 'gal (UK)', toBase: 4.54609 },
        { id: 'in3', label: 'Inches³', shortLabel: 'Cubic inch', symbol: 'in³', toBase: 0.016387064 },
        { id: 'ft3', label: 'Feet³', shortLabel: 'Cubic foot', symbol: 'ft³', toBase: 28.316846592 },
      ],
    },
    {
      id: 'temperature',
      name: 'Temperature',
      defaultFrom: 'c',
      defaultTo: 'f',
      defaultValue: '',
      quickEquivalents: ['c', 'f', 'k'],
      isTemperature: true,
      units: [
        { id: 'c', label: 'Celsius', shortLabel: 'Celsius', symbol: '°C' },
        { id: 'f', label: 'Fahrenheit', shortLabel: 'Fahrenheit', symbol: '°F' },
        { id: 'k', label: 'Kelvin', shortLabel: 'Kelvin', symbol: 'K' },
      ],
    },
    {
      id: 'area',
      name: 'Area',
      defaultFrom: 'ft2',
      defaultTo: 'm2',
      defaultValue: '',
      quickEquivalents: ['cm2', 'm2', 'in2', 'ft2', 'yd2', 'ac'],
      units: [
        { id: 'mm2', label: 'Square millimeters', shortLabel: 'mm²', symbol: 'mm²', toBase: 1e-6 },
        { id: 'cm2', label: 'Square centimeters', shortLabel: 'cm²', symbol: 'cm²', toBase: 1e-4 },
        { id: 'm2', label: 'Square meters', shortLabel: 'm²', symbol: 'm²', toBase: 1 },
        { id: 'km2', label: 'Square kilometers', shortLabel: 'km²', symbol: 'km²', toBase: 1e6 },
        { id: 'in2', label: 'Square inches', shortLabel: 'in²', symbol: 'in²', toBase: 0.00064516 },
        { id: 'ft2', label: 'Square feet', shortLabel: 'ft²', symbol: 'ft²', toBase: 0.09290304 },
        { id: 'yd2', label: 'Square yards', shortLabel: 'yd²', symbol: 'yd²', toBase: 0.83612736 },
        { id: 'ac', label: 'Acres', shortLabel: 'Acre', symbol: 'ac', toBase: 4046.8564224 },
        { id: 'ha', label: 'Hectares', shortLabel: 'Hectare', symbol: 'ha', toBase: 10000 },
      ],
    },
    {
      id: 'speed',
      name: 'Speed',
      defaultFrom: 'mph',
      defaultTo: 'kmh',
      defaultValue: '',
      quickEquivalents: ['mms', 'ms', 'kmh', 'mph', 'fts', 'kn'],
      units: [
        { id: 'mms', label: 'Millimeters per second', shortLabel: 'mm/s', symbol: 'mm/s', toBase: 0.001 },
        { id: 'ms', label: 'Meters per second', shortLabel: 'm/s', symbol: 'm/s', toBase: 1 },
        { id: 'kmh', label: 'Kilometers per hour', shortLabel: 'km/h', symbol: 'km/h', toBase: 1 / 3.6 },
        { id: 'mph', label: 'Miles per hour', shortLabel: 'mph', symbol: 'mph', toBase: 0.44704 },
        { id: 'fts', label: 'Feet per second', shortLabel: 'ft/s', symbol: 'ft/s', toBase: 0.3048 },
        { id: 'kn', label: 'Knots', shortLabel: 'Knot', symbol: 'kn', toBase: 1852 / 3600 },
      ],
    },
    {
      id: 'pressure',
      name: 'Pressure',
      defaultFrom: 'psi',
      defaultTo: 'bar',
      defaultValue: '',
      quickEquivalents: ['pa', 'kpa', 'mpa', 'bar', 'psi', 'atm'],
      units: [
        { id: 'pa', label: 'Pascals', shortLabel: 'Pascal', symbol: 'Pa', toBase: 1 },
        { id: 'kpa', label: 'Kilopascals', shortLabel: 'Kilopascal', symbol: 'kPa', toBase: 1000 },
        { id: 'mpa', label: 'Megapascals', shortLabel: 'Megapascal', symbol: 'MPa', toBase: 1e6 },
        { id: 'bar', label: 'Bar', shortLabel: 'Bar', symbol: 'bar', toBase: 100000 },
        { id: 'psi', label: 'Pounds per square inch', shortLabel: 'psi', symbol: 'psi', toBase: 6894.757293168361 },
        { id: 'inhg', label: 'Inches of mercury', shortLabel: 'inHg', symbol: 'inHg', toBase: 3386.389 },
        { id: 'atm', label: 'Atmospheres', shortLabel: 'Atmosphere', symbol: 'atm', toBase: 101325 },
      ],
    },
    {
      id: 'torque',
      name: 'Torque',
      defaultFrom: 'lbft',
      defaultTo: 'nm',
      defaultValue: '',
      quickEquivalents: ['nm', 'lbft', 'lbin', 'kgfm'],
      units: [
        { id: 'nm', label: 'Newton-meters', shortLabel: 'N·m', symbol: 'N·m', toBase: 1 },
        { id: 'lbft', label: 'Pound-feet', shortLabel: 'lb·ft', symbol: 'lb·ft', toBase: 1.3558179483314004 },
        { id: 'lbin', label: 'Pound-inches', shortLabel: 'lb·in', symbol: 'lb·in', toBase: 0.1129848290276167 },
        { id: 'kgfm', label: 'Kilogram-force meters', shortLabel: 'kgf·m', symbol: 'kgf·m', toBase: 9.80665 },
      ],
    },
    {
      id: 'energy',
      name: 'Energy',
      defaultFrom: 'kwh',
      defaultTo: 'kj',
      defaultValue: '',
      quickEquivalents: ['j', 'kj', 'cal', 'kcal', 'wh', 'btu'],
      units: [
        { id: 'j', label: 'Joules', shortLabel: 'Joule', symbol: 'J', toBase: 1 },
        { id: 'kj', label: 'Kilojoules', shortLabel: 'Kilojoule', symbol: 'kJ', toBase: 1000 },
        { id: 'cal', label: 'Calories', shortLabel: 'Calorie', symbol: 'cal', toBase: 4.184 },
        { id: 'kcal', label: 'Kilocalories', shortLabel: 'Kilocalorie', symbol: 'kcal', toBase: 4184 },
        { id: 'wh', label: 'Watt-hours', shortLabel: 'Wh', symbol: 'Wh', toBase: 3600 },
        { id: 'kwh', label: 'Kilowatt-hours', shortLabel: 'kWh', symbol: 'kWh', toBase: 3600000 },
        { id: 'btu', label: 'British thermal units', shortLabel: 'BTU', symbol: 'BTU', toBase: 1055.05585262 },
      ],
    },
    {
      id: 'power',
      name: 'Power',
      defaultFrom: 'hp_mech',
      defaultTo: 'kw',
      defaultValue: '',
      quickEquivalents: ['w', 'kw', 'hp_mech', 'hp_metric', 'ftlbfs'],
      units: [
        { id: 'w', label: 'Watts', shortLabel: 'Watt', symbol: 'W', toBase: 1 },
        { id: 'kw', label: 'Kilowatts', shortLabel: 'Kilowatt', symbol: 'kW', toBase: 1000 },
        { id: 'hp_mech', label: 'Horsepower (mechanical)', shortLabel: 'hp (mech)', symbol: 'hp', toBase: 745.6998715822702 },
        { id: 'hp_metric', label: 'Horsepower (metric)', shortLabel: 'hp (metric)', symbol: 'PS', toBase: 735.49875 },
        { id: 'ftlbfs', label: 'Foot-pounds per second', shortLabel: 'ft·lbf/s', symbol: 'ft·lbf/s', toBase: 1.3558179483314004 },
      ],
    },
    {
      id: 'time',
      name: 'Time',
      defaultFrom: 'hr',
      defaultTo: 'min',
      defaultValue: '',
      quickEquivalents: ['ms', 's', 'min', 'hr', 'd', 'wk'],
      units: [
        { id: 'ns', label: 'Nanoseconds', shortLabel: 'Nanosecond', symbol: 'ns', toBase: 1e-9 },
        { id: 'us', label: 'Microseconds', shortLabel: 'Microsecond', symbol: 'µs', toBase: 1e-6 },
        { id: 'ms', label: 'Milliseconds', shortLabel: 'Millisecond', symbol: 'ms', toBase: 0.001 },
        { id: 's', label: 'Seconds', shortLabel: 'Second', symbol: 's', toBase: 1 },
        { id: 'min', label: 'Minutes', shortLabel: 'Minute', symbol: 'min', toBase: 60 },
        { id: 'hr', label: 'Hours', shortLabel: 'Hour', symbol: 'h', toBase: 3600 },
        { id: 'd', label: 'Days', shortLabel: 'Day', symbol: 'd', toBase: 86400 },
        { id: 'wk', label: 'Weeks', shortLabel: 'Week', symbol: 'wk', toBase: 604800 },
        { id: 'yr', label: 'Years (365.25 d)', shortLabel: 'Year', symbol: 'yr', toBase: 31557600 },
      ],
    },
    {
      id: 'angle',
      name: 'Angle',
      defaultFrom: 'deg',
      defaultTo: 'rad',
      defaultValue: '',
      quickEquivalents: ['deg', 'rad', 'grad'],
      units: [
        { id: 'deg', label: 'Degrees', shortLabel: 'Degree', symbol: '°', toBase: 1 },
        { id: 'rad', label: 'Radians', shortLabel: 'Radian', symbol: 'rad', toBase: 180 / Math.PI },
        { id: 'grad', label: 'Gradians', shortLabel: 'Gradian', symbol: 'grad', toBase: 0.9 },
      ],
    },
    {
      id: 'data',
      name: 'Data',
      defaultFrom: 'gb',
      defaultTo: 'mb',
      defaultValue: '',
      quickEquivalents: ['bit', 'byte', 'kb', 'mb', 'gb', 'tb'],
      note: 'Switch between Decimal (SI, base 1000) and Binary (IEC, base 1024).',
      units: [
        { id: 'bit', label: 'Bits', shortLabel: 'Bit', symbol: 'b', toBase: 0.125, toBaseBinary: 0.125 },
        { id: 'byte', label: 'Bytes', shortLabel: 'Byte', symbol: 'B', toBase: 1, toBaseBinary: 1 },
        { id: 'kb', label: 'Kilobytes', binaryLabel: 'Kibibytes', shortLabel: 'Kilobyte', binaryShortLabel: 'Kibibyte', symbol: 'KB', binarySymbol: 'KiB', toBase: 1e3, toBaseBinary: 1024 },
        { id: 'mb', label: 'Megabytes', binaryLabel: 'Mebibytes', shortLabel: 'Megabyte', binaryShortLabel: 'Mebibyte', symbol: 'MB', binarySymbol: 'MiB', toBase: 1e6, toBaseBinary: 1024 ** 2 },
        { id: 'gb', label: 'Gigabytes', binaryLabel: 'Gibibytes', shortLabel: 'Gigabyte', binaryShortLabel: 'Gibibyte', symbol: 'GB', binarySymbol: 'GiB', toBase: 1e9, toBaseBinary: 1024 ** 3 },
        { id: 'tb', label: 'Terabytes', binaryLabel: 'Tebibytes', shortLabel: 'Terabyte', binaryShortLabel: 'Tebibyte', symbol: 'TB', binarySymbol: 'TiB', toBase: 1e12, toBaseBinary: 1024 ** 4 },
      ],
    },
  ];

  const CATEGORY_MAP = CATEGORIES.reduce((acc, cat) => {
    acc[cat.id] = cat;
    return acc;
  }, {});

  // Inline SVG icons matching Lucide icons from original app
  const CATEGORY_ICON_SVGS = {
    length: '<path d="M21.3 15.3a2.4 2.4 0 0 1 0 3.4l-2.6 2.6a2.4 2.4 0 0 1-3.4 0L2.7 8.7a2.41 2.41 0 0 1 0-3.4l2.6-2.6a2.41 2.41 0 0 1 3.4 0Z"/><path d="m14.5 12.5 2-2"/><path d="m11.5 9.5 2-2"/><path d="m8.5 6.5 2-2"/><path d="m17.5 15.5 2-2"/>',
    mass: '<path d="m16 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z"/><path d="m2 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z"/><path d="M7 21h10"/><path d="M12 3v18"/><path d="M3 7h2c2 0 5-1 7-2 2 1 5 2 7 2h2"/>',
    volume: '<path d="M4.5 3h15"/><path d="M6 3v16a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V3"/><path d="M6 14h12"/>',
    temperature: '<path d="M14 4v10.54a4 4 0 1 1-4 0V4a2 2 0 0 1 4 0Z"/>',
    area: '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M3 12h18"/><path d="M12 3v18"/>',
    speed: '<path d="m12 14 4-4"/><path d="M3.34 19a10 10 0 1 1 17.32 0"/>',
    pressure: '<path d="M22 12h-2.48a2 2 0 0 0-1.93 1.46l-2.35 8.36a.25.25 0 0 1-.48 0L9.24 2.18a.25.25 0 0 0-.48 0l-2.35 8.36A2 2 0 0 1 4.49 12H2"/>',
    torque: '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>',
    energy: '<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/>',
    power: '<path d="M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z"/>',
    time: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
    angle: '<circle cx="12" cy="12" r="10"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/>',
    data: '<line x1="22" x2="2" y1="12" y2="12"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/><line x1="6" x2="6.01" y1="16" y2="16"/><line x1="10" x2="10.01" y1="16" y2="16"/>',
  };

  function getCategory(id) {
    return CATEGORY_MAP[id] || CATEGORIES[0];
  }

  function getUnit(category, unitId) {
    return category.units.find((u) => u.id === unitId) || category.units[0];
  }

  function getUnitSymbol(unit, dataMode) {
    if (dataMode === 'binary' && unit.binarySymbol) return unit.binarySymbol;
    return unit.symbol;
  }

  function getUnitDisplayLabel(unit, dataMode) {
    const label = dataMode === 'binary' && unit.binaryLabel ? unit.binaryLabel : unit.label;
    const symbol = getUnitSymbol(unit, dataMode);
    return `${label} (${symbol})`;
  }

  window.UnitData = {
    CATEGORIES,
    CATEGORY_MAP,
    CATEGORY_ICON_SVGS,
    getCategory,
    getUnit,
    getUnitSymbol,
    getUnitDisplayLabel,
  };
})();
