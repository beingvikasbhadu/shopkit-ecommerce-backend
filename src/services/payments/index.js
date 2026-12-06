const providers = [require('./stripe'), require('./paypal'), require('./demo')];
const byId = Object.fromEntries(providers.map((p) => [p.id, p]));

module.exports = {
  get: (id) => byId[id],
  list: () => providers.map((p) => ({ id: p.id, label: p.label, enabled: p.enabled() })),
};
