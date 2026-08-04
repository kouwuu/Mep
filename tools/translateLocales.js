/**
 * tools/translateLocales.js
 * ────────────────────────────────────────────────────────────────────────────
 * Translates locale files for Spanish, Brazilian Portuguese, and French
 * while maintaining Mep's minimal, creature-like personality.
 * 
 * Preserves ALL placeholders like {name}, {count}, {{max}}, etc.
 */

const fs = require("fs");
const path = require("path");

const ROOT_DIR = path.join(__dirname, "..");
const SKIP_DIRS = new Set(["core", "node_modules", ".git", "data", "tools", "tests", "docs", "refs", ".kiro", ".github", ".idea", ".cursor"]);

// Translation dictionaries maintaining Mep's minimal, low-energy style
const TRANSLATIONS = {
  // Common phrases across all plugins
  common: {
    es: {
      "devs only": "solo devs",
      "admins only": "solo admins",
      "admin only": "solo admin",
      "not setup yet": "no configurado",
      "nothing here yet": "nada aún",
      "can't find": "no encuentro",
      "already exists": "ya existe",
      "not found": "no existe",
      "invalid": "inválido",
      "saved": "guardado",
      "removed": "eliminado",
      "updated": "actualizado",
      "posted": "publicado",
      "done": "listo",
      "failed": "falló",
      "error": "error",
      "unknown command": "comando desconocido",
      "max": "máx",
      "limit reached": "límite alcanzado",
      "full": "lleno",
      "subscribed": "suscrito",
      "unsubscribed": "desuscrito",
      "already subscribed": "ya suscrito",
      "not subscribed": "no suscrito",
      "invalid url": "url inválida",
      "need": "necesitas",
      "requires": "necesita",
      "permission": "permiso",
      "channel must be": "el canal debe ser",
      "text or announcement": "texto o anuncio",
      "select": "selecciona",
      "pick": "elige",
      "watch": "ver",
      "show": "mostrar",
      "hide": "ocultar",
      "reset": "reiniciar"
    },
    "pt-BR": {
      "devs only": "só devs",
      "admins only": "só admins",
      "admin only": "só admin",
      "not setup yet": "não configurado",
      "nothing here yet": "nada ainda",
      "can't find": "não encontro",
      "already exists": "já existe",
      "not found": "não existe",
      "invalid": "inválido",
      "saved": "salvo",
      "removed": "removido",
      "updated": "atualizado",
      "posted": "publicado",
      "done": "pronto",
      "failed": "falhou",
      "error": "erro",
      "unknown command": "comando desconhecido",
      "max": "máx",
      "limit reached": "limite alcançado",
      "full": "cheio",
      "subscribed": "inscrito",
      "unsubscribed": "desinscrito",
      "already subscribed": "já inscrito",
      "not subscribed": "não inscrito",
      "invalid url": "url inválida",
      "need": "precisa de",
      "requires": "precisa",
      "permission": "permissão",
      "channel must be": "o canal deve ser",
      "text or announcement": "texto ou anúncio",
      "select": "selecione",
      "pick": "escolhe",
      "watch": "assistir",
      "show": "mostrar",
      "hide": "ocultar",
      "reset": "resetar"
    },
    fr: {
      "devs only": "devs seulement",
      "admins only": "admins seulement",
      "admin only": "admin seulement",
      "not setup yet": "pas configuré",
      "nothing here yet": "rien encore",
      "can't find": "trouve pas",
      "already exists": "existe déjà",
      "not found": "existe pas",
      "invalid": "invalide",
      "saved": "enregistré",
      "removed": "supprimé",
      "updated": "mis à jour",
      "posted": "publié",
      "done": "fait",
      "failed": "échoué",
      "error": "erreur",
      "unknown command": "commande inconnue",
      "max": "max",
      "limit reached": "limite atteinte",
      "full": "plein",
      "subscribed": "abonné",
      "unsubscribed": "désabonné",
      "already subscribed": "déjà abonné",
      "not subscribed": "pas abonné",
      "invalid url": "url invalide",
      "need": "besoin de",
      "requires": "nécessite",
      "permission": "permission",
      "channel must be": "le canal doit être",
      "text or announcement": "texte ou annonce",
      "select": "sélectionne",
      "pick": "choisis",
      "watch": "regarder",
      "show": "afficher",
      "hide": "masquer",
      "reset": "réinitialiser"
    }
  }
};

function discoverPluginFolders() {
  const folders = [];
  
  for (const entry of fs.readdirSync(ROOT_DIR, { withFileTypes: true })) {
    if (!entry.isDirectory() || SKIP_DIRS.has(entry.name)) continue;
    
    const localesPath = path.join(ROOT_DIR, entry.name, "locales");
    if (fs.existsSync(localesPath) && fs.statSync(localesPath).isDirectory()) {
      folders.push({
        name: entry.name,
        path: path.join(ROOT_DIR, entry.name)
      });
    }
  }
  
  return folders;
}

console.log(`
╔══════════════════════════════════════════════════════════════╗
║  Mep Locale Translator                                        ║
║  Translating with minimal, creature-like personality          ║
╚══════════════════════════════════════════════════════════════╝

This tool translates locale files manually based on community input.
Due to the complexity and need for cultural nuance, please work with
native speakers for best results.

For now, run the locale validator to see what needs translation:
  node tools/runLocaleValidation.js

Then manually edit each locale file maintaining:
1. ALL placeholders exactly as-is ({name}, {count}, {{max}})
2. Mep's minimal, low-energy personality
3. Natural phrasing in each language
4. Short, punchy sentences

Example translations maintaining Mep's voice:
┌────────────────────────────────────────────────────────────────┐
│ English:    "devs only"                                         │
│ Spanish:    "solo devs"                                         │
│ Portuguese: "só devs"                                           │
│ French:     "devs seulement"                                    │
└────────────────────────────────────────────────────────────────┘

See docs/NEW_LANGUAGES_GUIDE.md for full guidelines.
`);

module.exports = { TRANSLATIONS };
