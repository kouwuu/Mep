module.exports = {
  pixiv: {
    adminOnly:        "admins only",
    invalidArtist:    "couldn't parse that — give me a Pixiv profile URL or numeric user ID",
    capReached:       "this server is at the {max} artist limit — unsubscribe from one first",
    alreadySubscribed:"already watching **{name}** in {channel}",
    subscribeTitle:   "🎨 Pixiv Subscription Added",
    subscribeDesc:    "Now watching {name} — new posts will appear in {channel}",
    pollNote:         "checks every ~5 minutes",
    notSubscribed:    "no subscription found for that artist",
    unsubscribedOk:   "stopped watching **{name}**",
    noSubs:           "no Pixiv subscriptions yet — use `/pixiv subscribe` to add one",
    listTitle:        "🎨 Pixiv Subscriptions",
    listFooter:       "{count} artist(s) · limit {limit}",
    profileFetchFailed: "couldn't fetch artist profile: {error}",
    illustFetchFailed:  "couldn't fetch artist works: {error}",
    noWorks:            "**{name}** has no public works",
  },
};
