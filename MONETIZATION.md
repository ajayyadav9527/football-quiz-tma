# Monetization

Football Quiz stays free to play and uses two opt-in ad paths:

- **Rewarded ads:** Monetag zone `12360467` is requested only after the player taps a reward action. Placement names are sent with `requestVar`; the game grants the reward only for `reward_event_type: valued`. A valued ad starts a 60-second per-session cooldown.
- **Promoted links:** the rotating header is identified as promoted and opens only on a user tap. Repeated opens are capped to one per 60 seconds in the app session.

The game has no paid booster flow. The front-end callback is useful for gameplay but is not a server-side revenue ledger. Check actual earnings in Monetag's publisher dashboard; a Monetag postback endpoint and secret are not configured here.
