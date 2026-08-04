/**
 * GENERAL/locales/es.js
 * Spanish translations for General plugin
 */

"use strict";

module.exports = {
  general: {
    config: {
      title: "configuración guardada",
      description: "Mep está usando esta configuración actualmente",
      noPermission: "necesitas permiso de **Administrar servidor** para cambiar esto",
      fields: {
        language: "🌐 idioma",
        timezone: "🕐 zona horaria"
      },
      footer: "los cambios toman efecto inmediatamente"
    },
    help: {
      title: "¿necesitas ayuda con Mep?",
      intro: "elige un tema abajo para aprender más",
      placeholder: "elige un tema...",
      footer: "usa el menú para cambiar entre temas",
      notFound: "Mep no pudo encontrar ese tema",
      topics: {
        config: {
          label: "idioma y zona horaria",
          desc: "cambia el idioma y zona horaria del servidor",
          emoji: "⚙️",
          content: "usa `/mep config` para cambiar el idioma y zona horaria del servidor\n\nactualmente soporta inglés, vietnamita, alemán y español"
        },
        autopost: {
          label: "Bluesky y Pixiv",
          desc: "publicar contenido nuevo automáticamente",
          emoji: "🎨",
          content: "obtén la URL de la tarjeta o UID y luego usa:\n\n`/bluesky subscribe [URL] #canal`\n`/pixiv subscribe [UID] #canal`\n\ncuando aparezcan posts nuevos, Mep los publicará en el canal"
        },
        music: {
          label: "Delviant Playlist",
          desc: "colección personal curada de Delviant",
          emoji: "🖤",
          content: "**descubre música nueva:**\n• `/music random` — reproduce una canción aleatoria (con botón shuffle)\n• `/music play [título]` — reproduce una canción específica\n• `/music latest` — reproduce la más nueva\n• `/music list` — explora la colección completa\n\n**recibe actualizaciones en tu servidor:**\n• `/music subscribe #canal` — canciones nuevas publicadas automáticamente\n• `/music unsubscribe #canal` — detener auto-publicación\n\n**géneros:** witch house, electroclash, angelcore, darkwave, phonk\n\ncurada por @delviant 🫶🏻"
        },
        userpic: {
          label: "Userpic",
          desc: "ver avatares y banners de usuarios",
          emoji: "🖼️",
          content: "muestra avatares y banners de tarjeta en alta resolución\n\n• `/avatar [usuario]` — mostrar avatar (detecta avatares específicos del servidor)\n• `/banner [usuario]` — mostrar banner de tarjeta\n\n**funciona entre servidores** — úsalo en cualquier lugar sin necesidad de instalar Mep"
        },
        eraser: {
          label: "Eraser",
          desc: "limpiar mensajes viejos automáticamente",
          emoji: "🧹",
          content: "los mensajes se eliminan automáticamente después de un tiempo establecido\n\nusa `/eraser setup` para habilitarlo en un canal"
        },
        card: {
          label: "tarjeta",
          desc: "lleva tu tarjeta a través de muchos servidores",
          emoji: "🪪",
          content: "crea una tarjeta que puedes llevar a cualquier lado\n\npuedes personalizar preferencias, favoritos, banners y temas\n\nla tarjeta sigue siendo visible en otros servidores mientras los enlaces de embeds estén permitidos\n\nusa `/card view` para ver la tarjeta"
        },
        reminder: {
          label: "recordatorio",
          desc: "establece recordatorios",
          emoji: "⏰",
          content: "cuando llegue el momento, Mep te recordará\n\nusa `/reminder set` para crear uno\n\npuedes hacer que se repita diariamente, semanalmente, mensualmente o anualmente\n\ngesiónalo con `/reminder config`, `/reminder list` y `/reminder remove`"
        },
        responder: {
          label: "respuestas automáticas",
          desc: "responder basado en palabras clave",
          emoji: "🤖",
          content: "crea disparadores para que el bot pueda responder cuando un mensaje coincida\n\nusa `/responder add` para agregar un disparador\n\ngesiónalo con `/responder list` y `/responder remove`"
        },
        welcomer: {
          label: "saludador",
          desc: "da la bienvenida a nuevos miembros",
          emoji: "👋",
          content: "los nuevos miembros son recibidos automáticamente\n\nusa `/welcomer set channel:#canal message:[mensaje]` para configurarlo\n\ncuando alguien se une, Mep elige un saludo al azar\n\ndeshabilítalo con `/welcomer remove`"
        },
        colorroles: {
          label: "roles de color",
          desc: "crea roles de color con un comando",
          emoji: "🌈",
          content: "permite que todos elijan su propio color de nombre\n\nusa `/colorroles setup` en el canal que quieras\n\nMep creará los roles de color y publicará el menú de selección\n\nelegir un nuevo color eliminará automáticamente el anterior para evitar duplicados"
        },
        replay: {
          label: "Replay",
          desc: "auto-embeds de enlaces multimedia",
          emoji: "🔄",
          content: "cuando publicas enlaces multimedia, Mep los convierte automáticamente a versiones con embed\n\n**plataformas soportadas:**\n• TikTok, Instagram, Facebook\n• YouTube Shorts, Twitter/X\n• Threads, Pixiv, Pinterest\n• Bilibili\n\nno se necesitan comandos — solo pega un enlace y Mep se encarga del resto"
        },
        assistant: {
          label: "@Mep",
          desc: "pide ayuda a Mep",
          emoji: "😼",
          content: "menciona @mep para:\n\n• analizar imágenes\n• resumir chat reciente\n• responder preguntas\n• chatear casualmente\n\ngratis: una vez cada 6 horas\nsupporters: ilimitado"
        },
        emojiThief: {
          label: "ladrón de emoji / sticker",
          desc: "recolecta emojis y stickers de mensajes",
          emoji: "🥷",
          content: "**cómo usarlo:**\n1. clic derecho en un mensaje\n2. elige **Apps → Steal Emoji / Sticker**\n3. Mep recopilará los archivos descargables para ti\n\n**soporta:** emojis personalizados, stickers de Discord, GIFs adjuntos, Tenor y Giphy\n\n**nota:** Mep necesita ser agregado a tu colección de apps primero\n\ntarjeta de Mep → Add App → Add to My Apps"
        },
        quote: {
          label: "citar este mensaje",
          desc: "convierte mensajes en tarjetas de cita personalizables",
          emoji: "💬",
          content: "**cómo usarlo:**\n1. clic derecho en cualquier mensaje\n2. elige **Apps → Quote This Message**\n3. personaliza estilo, fondo, fuente, colores y efectos\n4. haz clic en **Post** cuando esté listo\n\n**estilos:** Lyric (imagen + panel de texto), Classic (imagen completa con overlay), Meme (subtítulos en negrita)\n\n**efectos:** escala de grises, sepia, invertir, blur, pixelar, wave\n\ntodas las ediciones se previsualizan en vivo antes de publicar"
        }
      }
    }
  }
};
