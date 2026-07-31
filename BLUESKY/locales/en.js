module.exports = {
  bluesky: {
    adminOnly:        "admins only",
    invalidAccount:   "couldn't parse that — give me a handle (someone.bsky.social), a profile URL, or a DID",
    notFound:         "couldn't find that account on Bluesky — double-check the handle",
    capReached:       "this server is at the {max} account limit — unsubscribe from one first",
    alreadySubscribed:"already watching **{name}** in {channel}",
    subscribeTitle:   "🦋 Bluesky Subscription Added",
    subscribeDesc:    "Now watching {name} ({handle}) — new posts will appear in {channel}",
    pollNote:         "checks every ~5 minutes",
    notSubscribed:    "no subscription found for that account",
    unsubscribedOk:   "stopped watching **{name}**",
    noSubs:           "no Bluesky subscriptions yet — use `/bluesky subscribe` to add one",
    listTitle:        "🦋 Bluesky Subscriptions",
    listFooter:       "{count} account(s) · limit {limit}",
  },
};
