# Where the C# is different on purpose

## Replays, online play, mic and editor

- **Security camera:** the old code crashes when a level has a flat picture (a sprite) near the camera. The C# skips it.
- **Clips:** the browser's download links are not there; Unity writes files.
- **Low-resolution camera look:** its small sheet is emptied for each picture, because Unity keeps what was drawn on it.
- **Online:** a server message that is not proper data shows other error words than the browser's.
- **Voice chat:** an answer and an address that arrive in the same picture go out in the browser's order, answer first. Today's Unity build sends the address first.
- **Microphone meter:** gets small pieces of sound as in the browser (128 samples), not the 2048 of today's Unity build.

## Cars, clothes and things people hold

- **Ambulance windows:** every ambulance has panes of its own, so shooting out one leaves the others whole.
- **Things worn for one call** keep their size when a person's look changes in the middle of it.
- **Weave of hanging cloth** is drawn by Unity's own paint (`Paint.shader`), in the same amounts as the browser's.
