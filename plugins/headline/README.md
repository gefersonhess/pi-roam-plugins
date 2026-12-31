# Headline

![A conversation titled “Fix double charge at checkout”, in the sidebar and above the chat](images/headline.webp)

Names each conversation with a short written title instead of its first message. “hey, can you look at why the c…”
becomes “Fix double charge at checkout”. The title shows in the sidebar, and above the chat even while the sidebar is
open.

## Use it

There is nothing to set. Pi names a conversation by its first message as before, and the title replaces that name a
moment later.

- **A name you or an agent chose stays.** To change a title, rename the conversation: double-click it in the sidebar.
- **When there is too little to go on** (“hi”), Headline asks again after the next answer, up to five times.
- **Older conversations** get a title the next time their agent works, if they still have their first message as their
  name.

If you use `pedroklein.titles`, turn it off first. Otherwise both write titles:

```sh
pi-roam plugin off pedroklein.titles
```

## What it sends

One small request per try, to the conversation's own model. It holds at most about 6,000 characters: the start and end
of each message, and the start and end of the conversation. The request and its answer stay out of the conversation. The
cost counts in the conversation's figures.

## Limits

- The title doesn't change when the conversation moves to another subject.
- A title over 60 characters is dropped and asked for again.
- In a browser the title shares the row of the conversation's tabs.

## Credits

Based on [Titles](https://github.com/PedroKlein/pi-roam-plugins/tree/main/plugins/titles) by Pedro Klein (MIT). See
[`THIRD-PARTY-NOTICES.md`](THIRD-PARTY-NOTICES.md).
