/**
 * PIXIV/locales/es.js
 * Spanish translations for Pixiv plugin
 */

"use strict";

module.exports = {
  pixiv: {
    adminOnly: "solo admins",
    invalidArtist: "no entiendo — dame URL de perfil de Pixiv o ID de usuario numérico",
    capReached: "este servidor alcanzó el límite de {max} artistas — cancela uno primero",
    alreadySubscribed: "ya vigilando **{name}** en {channel}",
    subscribeTitle: "🎨 suscripción de Pixiv agregada",
    subscribeDesc: "vigilando {name} — posts nuevos aparecerán en {channel}",
    pollNote: "revisa cada ~5 minutos",
    notSubscribed: "no hay suscripción para ese artista",
    unsubscribedOk: "dejé de vigilar **{name}**",
    noSubs: "no hay suscripciones de Pixiv aún — usa `/pixiv subscribe` para agregar una",
    listTitle: "🎨 suscripciones de Pixiv",
    listFooter: "{count} artista(s) · límite {limit}",
    profileFetchFailed: "no pude obtener perfil del artista: {error}",
    illustFetchFailed: "no pude obtener obras del artista: {error}",
    noWorks: "**{name}** no tiene obras públicas",
  },
};
