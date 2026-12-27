// Réveil sans écran : quand iOS relance Dehors en arrière-plan (arrivée dans un lieu surveillé), aucune fenêtre ne s'ouvre,
// et React Native ne démarre qu'avec une fenêtre. On le démarre donc sans affichage : index.js tourne, et la tâche de
// src/lib/auto.ts reçoit l'arrivée. Si l'écran s'ouvre ensuite, il reprend le même moteur (initializeReactHost ne fait
// rien quand il tourne déjà).
const { withAppDelegate } = require("expo/config-plugins");

const MARK = "// dehors: réveil sans écran";
const CODE = `    ${MARK}
    let started = super.application(application, didFinishLaunchingWithOptions: launchOptions)
    DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) {
      if application.applicationState == .background && application.connectedScenes.isEmpty {
        factory.rootViewFactory.initializeReactHost(
          launchOptions: nil,
          bundleConfiguration: factory.bundleConfiguration,
          devMenuConfiguration: factory.devMenuConfiguration ?? RCTDevMenuConfiguration.default()
        )
      }
    }
    return started`;
const FROM = "    return super.application(application, didFinishLaunchingWithOptions: launchOptions)";

module.exports = (config) =>
  withAppDelegate(config, (c) => {
    if (c.modResults.contents.includes(MARK)) return c;
    if (!c.modResults.contents.includes(FROM)) throw new Error("plugins/reveil.js : AppDelegate.swift a changé, à revoir.");
    c.modResults.contents = c.modResults.contents.replace(FROM, CODE);
    return c;
  });
