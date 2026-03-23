function normalizeText(value) {
  return String(value || '').trim().toLowerCase();
}

function getMaterialCode(material) {
  const map = {
    alpacril: '1',
    wayra: '2',
    alpino: '3',
    angora: '4',
    iris: '5',
    brillo: '6',
    accesorio: '7',
    peleteria: '8',
    'baby rabit': '9'
  };

  return map[normalizeText(material)] || '0';
}

function getModelCode(model) {
  const map = {
    boinas: 'B',
    canguro: 'CG',
    capa: 'CP',
    cartera: 'CA',
    chal: 'CH',
    chalina: 'CHL',
    chompa: 'C',
    chompon: 'CN',
    chullo: 'CL',
    cuellera: 'CU',
    escapin: 'ES',
    falda: 'FA',
    gorra: 'GO',
    guantes: 'GN',
    maletin: 'ML',
    medias: 'MED',
    mochila: 'MO',
    morral: 'MR',
    poncho: 'P',
    'poncho bolero': 'PB',
    sombrero: 'SB',
    vincha: 'VI',
    chaleco: 'CHA'
  };

  return map[normalizeText(model)] || 'X';
}

function getColorCode(color) {
  const clean = String(color || '').trim().toUpperCase().replace(/\s+/g, '');
  if (!clean) return 'SC';
  return clean.slice(0, 2);
}

function buildVariantSku(product, variant, sequence = 1) {
  const materialCode = getMaterialCode(product.material);
  const modelCode = getModelCode(product.model);
  const colorCode = getColorCode(variant.color);
  const serial = String(sequence).padStart(3, '0');
  return `${materialCode}${modelCode}${colorCode}${serial}`;
}

module.exports = {
  normalizeText,
  getMaterialCode,
  getModelCode,
  getColorCode,
  buildVariantSku
};
