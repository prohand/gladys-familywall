# FamilyWall

The family calendar and the lists (shopping, to-do) of [FamilyWall](https://www.familywall.com), the family organizer, in Gladys Assistant: count today's appointments, get warned before an event, add "Milk" to the shopping list from a scene.

## Install

1. In Gladys, open **Integrations**, then the external integrations store.
2. Search for **FamilyWall** and click **Install**.
3. Wait for the container to start: the integration shows up in the list.

## Configuration

Open the **Configuration** tab of the integration:

- **E-mail** and **Password**: those of your FamilyWall account (Gladys stores the password as a secret).
- **Refresh interval**: seconds between two reads of FamilyWall (5 minutes by default).
- **Calendar horizon**: number of days counted in the "upcoming events" (7 by default, 30 at most).
- **Reminder**: minutes before a timed event the "event coming up" trigger fires (15 by default).
- **Language of the device texts**: language of the device names and of the texts they publish.

Save, then click **Test the connection**: the message names the family found, the number of lists and of upcoming events. The connection status stays at the top of the screen.

FamilyWall has no official API: the integration uses the one of its website, like the web app does. If FamilyWall changes it, the integration may stop working until it is updated. When your account belongs to several families, the first one is read.

## Devices

In the **Discovery** tab, add the devices you want:

- **Calendar** _(family name)_: number of events today, number of upcoming events, and the next event as text ("Tue 1 14:30 · Dentist").
- **FamilyWall** _(list name)_, one per list: items left, items in total, and what is left to do ("Milk, Eggs (12)").

A list created in FamilyWall shows up in Discovery at the next refresh (or with **Test the connection**).

## Scenes and dashboards

**Scene triggers**

- **Item added to a FamilyWall list**: someone added an item, from the app, the website or a voice assistant. Filter: the list. Variables: the item, the list name, the number of items left.
- **Item ticked off a FamilyWall list**: an item was bought or done. Same filter and variables.
- **FamilyWall event coming up**: an event starts in _Reminder_ minutes (all-day events fire at midnight). Filter: with a time or all day. Variables: the event, the location, the start time, the minutes left.

Changes are seen at each refresh: a trigger may come up to one refresh interval after the change. The changes Gladys makes itself (actions below) fire nothing, to avoid loops.

**Scene actions**

- **Add an item to a FamilyWall list**: the list and the item ("Milk"). Outputs: the item identifier and the number of items left.
- **Tick off an item of a FamilyWall list**: the list and the item, case and accents ignored ("oeufs" ticks off "Œufs"). Outputs: ticked off or not, the item, the number left.
- **Refresh FamilyWall**: reads FamilyWall now. Outputs: events today, upcoming events, next event — handy for a morning announcement.

**Dashboard widget**

**FamilyWall overview**: events today and coming up, the next appointments, a list (the shopping list, or the one chosen in the widget settings) with an **Add an item** button to type an item, and a **Refresh** button.

## Help

A question or a problem? Ask on the [Gladys community forum](https://community.gladysassistant.com) or open an issue on the [GitHub repository](https://github.com/prohand/gladys-familywall/issues).
