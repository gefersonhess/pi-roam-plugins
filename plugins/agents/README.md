# Agents

![The agents panel at the foot of the sidebar, with a done, an idle, a blocked and a working conversation](images/agents.webp)

Shows your conversations and what each one is doing, the way [Herdr](https://github.com/herdrdev/herdr) shows its
agents. The panel sits at the foot of the coding sidebar, below your projects. It stays there while the list above
scrolls. Click a row to open its conversation.

## Status

| Mark | Status | Meaning |
| :--- | :--- | :--- |
| `●` red | blocked | The agent asked something and waits for your answer. |
| `×` red | failed | The last run ended with an error. |
| moving dots | working | The agent is running. |
| `✓` blue | done | The agent answered and you haven't looked yet. |
| `○` green | idle | Nothing is running and you have seen the last answer. |

A conversation with an open question shows as blocked even while it works.

## Which conversations it lists

Conversations from every project you can open:

- all that are blocked, working or done, however old;
- the rest for a day after their last message.

The panel takes up to 40% of the window's height, then scrolls. It loads 50 conversations at a time; **more** at the end
of the list loads the next ones.

## Order

Click the word at the panel's top right to switch. The choice is kept on this device.

- **grouped:** by project, then by name. Rows keep their place when a status changes.
- **priority:** blocked first, then failed, done, working and idle. The newest comes first within each.

![The panel ordered by priority, the blocked conversation first](images/priority.webp)

## Collapsed sidebar and phone

Collapse the sidebar and the marks stay. Hover over one to see the conversation's name and status.

![The collapsed sidebar with one mark per conversation](images/collapsed.webp)

On a phone the panel is in the sidebar's drawer.

## Limits

- The panel is part of the coding app's sidebar. Pages without that sidebar, such as Home, don't show it.
- It replaces the sidebar's foot (`RailFootView`) and draws Pi's own buttons again below the panel. Another plugin that
  replaces the foot can't be used at the same time.
