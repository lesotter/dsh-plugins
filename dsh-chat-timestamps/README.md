# Message timestamps

Adds an always-visible date and time stamp to the main conversational messages in Chat:

- Above each durable user message, including mid-turn steering messages.
- At the end of each assistant reply (the closing assistant message of a turn).

The stamp shows the full date and time to the second in the browser's local time
zone. Hovering it shows the full weekday, date, time, and time zone.

## Limitations

- Pending local submissions and pending steering bubbles are not stamped until
  the message becomes durable.
- Intermediate assistant process steps inside a multi-step turn are not stamped
  individually; the turn's closing assistant reply carries the stamp.
- Only messages in the currently loaded conversation window are present.

Turn the plugin off to restore the original message rows.
