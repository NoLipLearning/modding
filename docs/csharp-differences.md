# Where the C# is different on purpose

## Replays, online play, mic and editor

- **Security camera:** the old code crashes when a level has a flat picture (a sprite) near the camera. The C# skips it.
- **Clips:** the browser's download links are not there; Unity writes files.
- **Low-resolution camera look:** its small sheet is emptied for each picture, because Unity keeps what was drawn on it.
- **Online:** a server message that is not proper data shows other error words than the browser's.
- **Voice chat:** an answer and an address that arrive in the same picture go out in the browser's order, answer first. Today's Unity build sends the address first.
- **Microphone meter:** gets small pieces of sound as in the browser (128 samples), not the 2048 of today's Unity build.

## Menus, settings and saves

- **A save that cannot be read** is put aside under `ci-save-unreadable`. The old code starts a new career and writes over it.
- **Importing a save and starting over** keep the save from before under `ci-save-before`.
- **A browser career can be brought over once:** a new player gets a card on the title screen, and picks the file they saved in the browser game's settings. It never replaces a career that has something in it. The answer is kept under `ci-browser-import`.
- **A damaged horde record** (the word `null`) counts as no record. The old code crashes.
- **Enter in an open list with no chosen row** does nothing. The old Unity page throws an error.
- **Where today's Unity page does not do what a browser does, the C# does what the browser does:** the demo's card, the microphone test that never stopped, the invisible box after a failed copy, and the size and length limit of the comment boxes.
