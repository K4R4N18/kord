function escapeXml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getInitials(name, fallback = 'KU') {
  return (
    String(name || fallback)
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() || '')
      .join('') || fallback
  );
}

function makeAvatar(initials, bgHex = '#6366f1') {
  const safeInitials = escapeXml(String(initials || 'KU').slice(0, 2).toUpperCase());
  const safeColor = /^#[0-9a-fA-F]{3,8}$/.test(bgHex) ? bgHex : '#6366f1';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128"><rect width="128" height="128" rx="64" fill="${safeColor}"/><text x="64" y="75" text-anchor="middle" fill="#ffffff" font-family="Inter, Arial, sans-serif" font-size="44" font-weight="700">${safeInitials}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

module.exports = { getInitials, makeAvatar };
