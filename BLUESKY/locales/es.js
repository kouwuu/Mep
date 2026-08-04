/**
 * BLUESKY/locales/es.js
 * Spanish translations for Bluesky plugin
 */

"use strict";

module.exports = {
  bluesky: {
    adminOnly: "solo admins",
    invalidAccount: "no entiendo — dame un handle (alguien.bsky.social), URL de perfil, o DID",
    notFound: "no encuentro esa cuenta en Bluesky — revisa el handle",
    capReached: "este servidor alcanzó el límite de {max} cuentas — cancela una primero",
    alreadySubscribed: "ya vigilando **{name}** en {channel}",
    subscribeTitle: "🦋 suscripción de Bluesky agregada",
    subscribeDesc: "vigilando {name} ({handle}) — posts nuevos aparecerán en {channel}",
    pollNote: "revisa cada ~5 minutos",
    notSubscribed: "no hay suscripción para esa cuenta",
    unsubscribedOk: "dejé de vigilar **{name}**",
    noSubs: "no hay suscripciones de Bluesky aún — usa `/bluesky subscribe` para agregar una",
    listTitle: "🦋 suscripciones de Bluesky",
    listFooter: "{count} cuenta(s) · límite {limit}",
  },
};
