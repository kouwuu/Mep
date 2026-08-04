"use strict";

module.exports = {
  general: {
    config: {
      title: "Einstellungen gespeichert",
      description: "Mep verwendet gerade diese Einstellungen",
      noPermission: "du brauchst die Berechtigung **Server verwalten**, um diesen Teil zu ändern",
      fields: {
        language: "🌐 Sprache",
        timezone: "🕐 Zeitzone",
      },
      footer: "Änderungen gelten sofort",
    },

    help: {
      title: "Braucht Mep Hilfe?",
      intro: "Wähle unten ein Thema aus, um mehr zu erfahren",
      placeholder: "Thema auswählen...",
      footer: "Verwende das Menü, um zwischen Themen zu wechseln",
      notFound: "Mep hat diesen Bereich nicht gefunden",

      topics: {
        config: {
          label: "Sprache & Zeitzone",
          desc: "Sprache und Zeitzone für den Server ändern",
          emoji: "⚙️",
          content:
            "Verwende `/mep config`, um die Sprache und Zeitzone des Servers zu ändern.\n\nAktuell werden Englisch, Vietnamesisch und Deutsch unterstützt.",
        },

        autopost: {
          label: "Bluesky & Pixiv",
          desc: "Neue Beiträge automatisch posten",
          emoji: "🎨",
          content:
            "Hole die Profil-URL oder die UID und verwende dann:\n\n`/bluesky subscribe [URL] #kanal`\n`/pixiv subscribe [UID] #kanal`\n\nWenn neue Inhalte verfügbar sind, postet Mep sie direkt in den Kanal.",
        },

        music: {
          label: "Delviant Playlist",
          desc: "Delviants persönlich kuratierte Sammlung",
          emoji: "🖤",
          content:
            "**Neue Musik entdecken:**\n• `/music random` — zufälligen Track abspielen (mit Shuffle-Button)\n• `/music play [titel]` — bestimmten Track abspielen\n• `/music latest` — neueste Hinzufügung abspielen\n• `/music list` — vollständige Sammlung durchsuchen\n\n**Updates auf deinem Server erhalten:**\n• `/music subscribe #kanal` — neu kuratierte Tracks automatisch posten\n• `/music unsubscribe #kanal` — Auto-Posts stoppen\n\n**Genres:** Witch House, Electroclash, Angelcore, Darkwave, Phonk\n\nkuratiert von @delviant 🫶🏻",
        },

        userpic: {
          label: "Userpic",
          desc: "Benutzer-Avatare und Banner anzeigen",
          emoji: "🖼️",
          content:
            "Hochauflösende Avatare und Profilbanner anzeigen.\n\n• `/avatar [benutzer]` — Avatar anzeigen (erkennt serverspezifische Avatare)\n• `/banner [benutzer]` — Profilbanner anzeigen\n\n**Funktioniert serverübergreifend** — überall ohne Mep-Installation nutzbar.",
        },

        eraser: {
          label: "Eraser",
          desc: "Alte Nachrichten automatisch aufräumen",
          emoji: "🧹",
          content:
            "Nachrichten werden nach einer bestimmten Zeit automatisch gelöscht.\n\nVerwende `/eraser setup`, um es für einen Kanal zu aktivieren.",
        },

        card: {
          label: "Profil",
          desc: "Profil über mehrere Server mitnehmen",
          emoji: "🪪",
          content:
            "Erstelle ein Profil, das du überall mitnehmen kannst.\n\nDu kannst Vorlieben, Favoriten, Banner und Themes anpassen.\n\nDas Profil ist auch auf anderen Servern sichtbar, solange Embed-Links erlaubt sind.\n\nVerwende `/card view`, um das Profil zu sehen.",
        },

        reminder: {
          label: "Erinnerung",
          desc: "Erinnerungen festlegen",
          emoji: "⏰",
          content:
            "Wenn die Zeit gekommen ist, erinnert Mep dich.\n\nVerwende `/reminder set`, um eine Erinnerung zu erstellen.\n\nDu kannst sie täglich, wöchentlich, monatlich oder jährlich wiederholen lassen.\n\nVerwalte sie mit `/reminder config`, `/reminder list` und `/reminder remove`.",
        },

        responder: {
          label: "Automatische Antworten",
          desc: "Auf Schlüsselwörter reagieren",
          emoji: "🤖",
          content:
            "Erstelle Trigger, damit der Bot auf passende Nachrichten antwortet.\n\nVerwende `/responder add`, um einen Trigger hinzuzufügen.\n\nVerwalte sie mit `/responder list` und `/responder remove`.",
        },

        welcomer: {
          label: "Welcomer",
          desc: "Neue Mitglieder begrüßen",
          emoji: "👋",
          content:
            "Neue Mitglieder werden automatisch begrüßt.\n\nVerwende `/welcomer set channel:#kanal message:[nachricht]`, um es einzurichten.\n\nWenn jemand beitritt, wählt Mep zufällig eine Begrüßung aus.\n\nDeaktiviere es mit `/welcomer remove`.",
        },

        colorroles: {
          label: "Color Roles",
          desc: "Mit einem Befehl Farbrollen erstellen",
          emoji: "🌈",
          content:
            "Ermöglicht allen, ihre Namenfarbe selbst auszuwählen.\n\nVerwende `/colorroles setup` im gewünschten Kanal.\n\nMep erstellt die Farbrollen und veröffentlicht die Auswahl.\n\nBei einer neuen Auswahl wird die alte Farbe automatisch entfernt, um Doppelungen zu vermeiden.",
        },

        replay: {
          label: "Replay",
          desc: "Media-Links automatisch einbetten",
          emoji: "🔄",
          content:
            "Wenn du Media-Links postest, konvertiert Mep sie automatisch in einbettbare Versionen.\n\n**Unterstützte Plattformen:**\n• TikTok, Instagram, Facebook\n• YouTube Shorts, Twitter/X\n• Threads, Pixiv, Pinterest\n• Bilibili\n\nKeine Befehle nötig — füge einfach einen Link ein und Mep kümmert sich darum.",
        },

        assistant: {
          label: "@Mep",
          desc: "Mep um Dinge fragen",
          emoji: "😼",
          content:
            "@mep erwähnen, um:\n\n• Bilder zu analysieren\n• den letzten Chat zusammenzufassen\n• Fragen zu beantworten\n• zu plaudern\n\nkostenlos: einmal alle 6 Stunden\nUnterstützer: unbegrenzt",
        },

        emojiThief: {
          label: "Emoji / Sticker Thief",
          desc: "Emojis und Sticker aus Nachrichten sammeln",
          emoji: "🥷",
          content:
            "**So verwendest du es:**\n1. Rechtsklick auf eine Nachricht\n2. Wähle **Apps → Steal Emoji / Sticker**\n3. Mep sammelt die herunterladbaren Dateien für dich\n\n**Unterstützt:** benutzerdefinierte Emojis, Discord-Sticker, angehängte GIFs, Tenor und Giphy.\n\n**Hinweis:** Mep muss vorher zu deinen Apps hinzugefügt werden.\n\nProfil von Mep → Add App → Add to My Apps",
        },

        quote: {
          label: "Quote This Message",
          desc: "Nachrichten in anpassbare Zitatkarten verwandeln",
          emoji: "💬",
          content:
            "**So verwendest du es:**\n1. Rechtsklick auf eine Nachricht\n2. Wähle **Apps → Quote This Message**\n3. Stil, Hintergrund, Schriftart, Farben und Effekte anpassen\n4. Klick **Post** wenn fertig\n\n**Stile:** Lyric (Bild + Textfeld), Classic (Vollbild mit Overlay), Meme (fette Beschriftungen)\n\n**Effekte:** Grayscale, Sepia, Invert, Blur, Pixelate, Wave\n\nAlle Änderungen werden live angezeigt.",
        },
      },
    },
  },
};
