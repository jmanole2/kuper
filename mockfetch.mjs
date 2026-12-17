globalThis.fetch = async (u) => {
  const p = new URL(u).pathname; const J = (o) => ({ ok: true, status: 200, json: async () => o });
  if (p.endsWith('/me/permissions')) return J({ data: [] });
  if (p.endsWith('/me/accounts')) return J({ data: ['Tiin Thai','FatBastard','Brass Monkey Pizzería','Palermo Empanadas Argentinas','Chubbies Burger','Plaza Maclovia'].map((name, i) => ({ id: String(i), name, access_token: 't' + i })) });
  return J({ data: [] });
};
