export default async function handler(req, res) {
  const mod = await import('../server/src/index.js');
  return mod.default(req, res);
}
