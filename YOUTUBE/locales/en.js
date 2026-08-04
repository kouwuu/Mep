module.exports = {
  youtube: {
    adminOnly:        "admins only",
    invalidChannel:   "couldn't parse that — give me a YouTube channel URL, @handle, or channel ID (UC...)",
    notFound:         "couldn't find that YouTube channel — double-check the URL or handle",
    capReached:       "this server is at the {max} channel limit — unsubscribe from one first",
    alreadySubscribed:"already watching **{name}** in {channel}",
    subscribeTitle:   "📺 YouTube Subscription Added",
    subscribeDesc:    "Now watching {name} — new videos will appear in {channel}",
    pollNote:         "checks every ~10 minutes",
    notSubscribed:    "no subscription found for that channel",
    unsubscribedOk:   "stopped watching **{name}**",
    noSubs:           "no YouTube subscriptions yet — use `/youtube subscribe` to add one",
    listTitle:        "📺 YouTube Subscriptions",
    listFooter:       "{count} channel(s) · limit {limit}",
  },
};
