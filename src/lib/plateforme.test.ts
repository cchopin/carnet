import { describe, expect, it } from "vitest";
import { appareilMobile, s, systemeDe, touchePrincipale } from "./plateforme";

describe("textes selon le système", () => {
  it("laisse les textes tels quels sur un Mac", () => {
    expect(s("Fermer l'onglet (Cmd+W)", "mac")).toBe("Fermer l'onglet (Cmd+W)");
    expect(s("rangé dans le Trousseau de ce Mac", "mac")).toBe("rangé dans le Trousseau de ce Mac");
  });

  it("nomme les touches de Windows", () => {
    expect(s("Fermer l'onglet (Cmd+W)", "windows")).toBe("Fermer l'onglet (Ctrl+W)");
    expect(s("Cmd+Option+Gauche / Droite", "windows")).toBe("Ctrl+Alt+Gauche / Droite");
    expect(s("Cmd Maj F", "windows")).toBe("Ctrl Maj F");
  });

  it("emploie le vocabulaire de Windows", () => {
    expect(s("Le token est rangé dans le Trousseau de macOS.", "windows")).toBe(
      "Le token est rangé dans le Gestionnaire d'identification de Windows.",
    );
    expect(s("La clé est dans le Trousseau de ce Mac.", "windows")).toBe(
      "La clé est dans le Gestionnaire d'identification de ce PC.",
    );
    expect(s("Ce Mac et vos autres Mac", "windows")).toBe("Ce PC et vos autres ordinateurs");
    expect(s("Une notification de macOS", "windows")).toBe("Une notification de Windows");
  });

  it("ne touche pas aux mots qui ressemblent", () => {
    expect(s("Options de la commande", "windows")).toBe("Options de la commande");
  });
});

describe("sous Linux", () => {
  it("reconnaît le système à la signature du navigateur", () => {
    expect(systemeDe("Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/605.1.15")).toBe("linux");
    expect(systemeDe("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36")).toBe("windows");
    expect(systemeDe("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15")).toBe("mac");
  });

  it("nomme les touches comme sous Windows et garde le mot trousseau", () => {
    expect(s("Fermer l'onglet (Cmd+W)", "linux")).toBe("Fermer l'onglet (Ctrl+W)");
    expect(s("La clé est dans le Trousseau de ce Mac.", "linux")).toBe("La clé est dans le Trousseau de ce PC.");
    expect(s("Le token est rangé dans le Trousseau de macOS.", "linux")).toBe("Le token est rangé dans le Trousseau du système.");
    expect(s("The key is in the Keychain of this Mac.", "linux")).toBe("The key is in the keyring of this PC.");
    expect(s("Une notification de macOS", "linux")).toBe("Une notification de Linux");
  });
});

describe("sur téléphone", () => {
  it("parle d'appareil et de suppression", () => {
    expect(s("Ce Mac et vos autres Mac", "mobile")).toBe("Cet appareil et vos autres appareils");
    expect(s("un dossier de votre Mac, sur un autre Mac", "mobile")).toBe("un dossier de votre appareil, sur un autre appareil");
    expect(s("Le token est rangé dans le Trousseau de macOS.", "mobile")).toBe("Le token est rangé dans le Trousseau de cet appareil.");
    expect(s("Mettre à la corbeille", "mobile")).toBe("Supprimer");
    expect(s("Mettre la note « {0} » à la corbeille ?", "mobile")).toBe("Supprimer définitivement la note « {0} » ?");
    expect(s("Move the note “{0}” to the trash?", "mobile")).toBe("Permanently delete the note “{0}”?");
    expect(s("on this Mac and your other Macs", "mobile")).toBe("on this device and your other devices");
  });
});

describe("touche principale", () => {
  it("est Cmd sur un Mac et Ctrl sous Windows", () => {
    expect(touchePrincipale({ metaKey: true, ctrlKey: false }, false)).toBe(true);
    expect(touchePrincipale({ metaKey: false, ctrlKey: true }, false)).toBe(false);
    expect(touchePrincipale({ metaKey: false, ctrlKey: true }, true)).toBe(true);
  });
});

describe("appareil mobile", () => {
  it("reconnaît téléphones et tablettes, jamais un ordinateur", () => {
    const mac = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15";
    expect(appareilMobile("Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X)", 5)).toBe(true);
    expect(appareilMobile("Mozilla/5.0 (Linux; Android 16; Pixel 9)", 5)).toBe(true);
    // Un iPad se présente comme un Mac.
    expect(appareilMobile(mac, 5)).toBe(true);
    expect(appareilMobile(mac, 0)).toBe(false);
    expect(appareilMobile("Mozilla/5.0 (Windows NT 10.0; Win64; x64)", 10)).toBe(false);
  });
});
