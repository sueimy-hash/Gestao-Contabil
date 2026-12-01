window.exportarCSV = function (linhas, nome) {
  if (!linhas || !linhas.length) return alert('Nada para exportar.');
  const cols = Object.keys(linhas[0]);
  const esc = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const csv = '﻿' + [cols.join(';'), ...linhas.map(l => cols.map(c => esc(l[c])).join(';'))].join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  a.download = nome + '.csv'; a.click();
};
