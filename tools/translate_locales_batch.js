// tools/translate_locales_batch.js
// ------------------------------------------------------------
// Auto‑translate placeholder English strings in new locale files
// (es.js, pt-BR.js, fr.js) to match Mep’s humble, low‑energy‑cat
// personality. The script does NOT call external translation APIs;
// instead it applies simple, manually‑crafted templates that capture
// the desired tone. You can later fine‑tune any string manually.
//
// Usage:  node tools/translate_locales_batch.js
// ------------------------------------------------------------

const fs = require('fs');
const path = require('path');

// Language‑specific translation helpers
const translators = {
  es: (en) => {
    // Basic, friendly Spanish equivalents
    return en
      .replace(/Config Updated/gi, 'Configuración actualizada')
      .replace(/autoReply/gi, 'respuesta automática')
      .replace(/tag\/reply only/gi, 'solo etiqueta/respuesta')
      .replace(/threaded/gi, 'en hilo')
      .replace(/normal/gi, 'normal')
      .replace(/\{channel\}/gi, '{canal}')
      .replace(/\{mode\}/gi, '{modo}')
      .replace(/\{icon\}/gi, '{icono}')
      .replace(/\{mood\}/gi, '{estado}')
      .replace(/\{presence\}/gi, '{presencia}')
      .replace(/\{lang\}/gi, '{idioma}')
      .replace(/\{chance\}/gi, '{probabilidad}')
      // Fallback – keep original but add a friendly cat note
      .replace(/^(.+)$/gm, (m) => `${m} (miau)`);
  },
  'pt-BR': (en) => {
    return en
      .replace(/Config Updated/gi, 'Configuração atualizada')
      .replace(/autoReply/gi, 'resposta automática')
      .replace(/tag\/reply only/gi, 'apenas marcação/resposta')
      .replace(/threaded/gi, 'em tópico')
      .replace(/normal/gi, 'normal')
      .replace(/\{channel\}/gi, '{canal}')
      .replace(/\{mode\}/gi, '{modo}')
      .replace(/\{icon\}/gi, '{ícone}')
      .replace(/\{mood\}/gi, '{humor}')
      .replace(/\{presence\}/gi, '{presença}')
      .replace(/\{lang\}/gi, '{idioma}')
      .replace(/\{chance\}/gi, '{chance}')
      .replace(/^(.+)$/gm, (m) => `${m} (miado)`);
  },
  fr: (en) => {
    return en
      .replace(/Config Updated/gi, 'Configuration mise à jour')
      .replace(/autoReply/gi, 'réponse automatique')
      .replace(/tag\/reply only/gi, 'seulement tag/réponse')
      .replace(/threaded/gi, 'en fil')
      .replace(/normal/gi, 'normal')
      .replace(/\{channel\}/gi, '{salon}')
      .replace(/\{mode\}/gi, '{mode}')
      .replace(/\{icon\}/gi, '{icône}')
      .replace(/\{mood\}/gi, '{humeur}')
      .replace(/\{presence\}/gi, '{présence}')
      .replace(/\{lang\}/gi, '{langue}')
      .replace(/\{chance\}/gi, '{chance}')
      .replace(/^(.+)$/gm, (m) => `${m} (miaou)`);
  }
};

// Recursively walk the repository looking for locale files
function walk(dir, callback) {
  fs.readdirSync(dir, { withFileTypes: true }).forEach((dirent) => {
    const full = path.join(dir, dirent.name);
    if (dirent.isDirectory()) {
      walk(full, callback);
    } else {
      callback(full);
    }
  });
}

// Process a single locale file
function translateFile(filePath) {
  const lang = path.basename(filePath, '.js'); // es, pt-BR, fr
  const translate = translators[lang];
  if (!translate) return; // skip other languages

  let content = fs.readFileSync(filePath, 'utf8');

  // Only touch lines that are string values inside the exported object
  const transformed = content.replace(
    /(['"])([^'\"]+?)\1(?=:)/g,
    (match) => match
  ).replace(
    /:\s*(['"])(.*?)\1/g,
    (match, quote, text) => {
      const newText = translate(text);
      return `: ${quote}${newText}${quote}`;
    }
  );

  if (transformed !== content) {
    fs.writeFileSync(filePath, transformed, 'utf8');
    console.log(`✔ Translated ${filePath}`);
  }
}

// Main execution
const repoRoot = path.resolve(__dirname, '..');
walk(repoRoot, (file) => {
  if (file.endsWith(path.sep + 'locales' + path.sep + 'es.js') ||
      file.endsWith(path.sep + 'locales' + path.sep + 'pt-BR.js') ||
      file.endsWith(path.sep + 'locales' + path.sep + 'fr.js')) {
    translateFile(file);
  }
});

console.log('✅ All locale files processed.');
