// Retire l'autorisation « notifications à distance » (aps-environment), ajoutée toute seule par expo-notifications.
// Dehors n'envoie que des notifications locales (le rappel du soir), et un compte Apple gratuit ne peut pas signer
// une app qui la demande. À retirer le jour où l'app recevra des notifications envoyées par un serveur.
const { withEntitlementsPlist } = require("expo/config-plugins");

module.exports = (config) =>
  withEntitlementsPlist(config, (c) => {
    delete c.modResults["aps-environment"];
    return c;
  });
