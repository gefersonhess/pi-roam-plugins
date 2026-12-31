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

### Prioritize a project

Point at a row and click its star to prioritize the project it is in. On a phone the stars always show. All the
project's conversations get a filled star and move ahead of the other projects':

- in **grouped**, the project goes to the top of the panel;
- in **priority**, its conversations come first within each status. A blocked conversation elsewhere still comes before
  an idle one here.

The project you starred last is on top, so to rank several, start with the least important. Click a filled star to put
a project back. The ranking is yours alone and follows you to your other devices. It counts for conversations directly
in the project, not in projects inside it.

![The panel ordered by priority, the blocked conversation first and the Webshop project starred](images/priority.webp)

## Collapsed sidebar and phone

Collapse the sidebar and the marks stay. Hover over one to see the conversation's name and status.

![The collapsed sidebar with one mark per conversation](images/collapsed.webp)

On a phone the panel is in the sidebar's drawer.

## Limits

- The panel is part of the coding app's sidebar. Pages without that sidebar, such as Home, don't show it.
- It replaces the sidebar's foot (`RailFootView`) and draws Pi's own buttons again below the panel. Another plugin that
  replaces the foot can't be used at the same time.
