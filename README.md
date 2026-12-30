# Noonward

**Play it: https://fredfesty.github.io/noonward/**

![Noonward](docs/title.jpg)

A cinematic adventure without words, in the spirit of the side-view adventures of the Amiga in the early nineties. It is an original story in an original world.

The world turns so slowly that a day lasts a lifetime, and the sunlight burns. One city stays alive by rolling, for ever, inside the shade of its own giant sail. Tamsin mends that sail. One evening a rope snaps, she falls, and the shade leaves without her.

She has to catch up on foot, from shade to shade. On the way she finds Pell, a small beast that can open like an umbrella, and learns what the sail is made of.

## Playing

| | Keyboard | Gamepad |
|---|---|---|
| Walk, crouch, climb | arrows or WASD | stick or d-pad |
| Jump, hold on to an edge | Space | A |
| Use | X or E | X |
| Call Pell to give shade, and to fold again | C | Y |
| Pause | Esc | Start |

- Full sunlight kills within two seconds. Shade cools you down quickly.
- Heavy things move when you lean on them. Hold *use* to pull them.
- Watch what throws a shadow, what bends light, and what fears either.
- Dying costs a few steps at most. The game remembers your place.

Six chapters. Music and effects have their own volume in *Settings*. `F` full screen, `M` sound on or off, `G` picture quality.

## How it is made

One self-contained `index.html`: no libraries, no downloads, no image or sound files. Every model is sculpted in code and baked into meshes, the light and shade are computed as you play, and all music and sound is synthesised when the page opens.

```
node tools/bake.mjs      # sculpt the models
node tools/build.mjs     # write index.html
node tools/tape.mjs      # finish all six chapters by the rules (--late 20: with slow reactions)
node tools/check.mjs     # every checkpoint is a fair place to start from, wild input breaks nothing
node tools/replay.mjs garden /tmp/garden   # finish a chapter inside the real page, with pictures
node tools/overlap.mjs   # Tamsin never gets inside anything solid, in recorded and in wild play
node tools/touch.mjs     # no model in the page reaches into her on the way
node tools/volume.mjs    # settings rows go the right way by mouse and keys
node tools/songs.mjs     # check the music
```

The rules live in `src/sim`, the picture in `src/view` and `src/gfx`, the sound in `src/audio`.

Lettering: Josefin Sans, under the SIL Open Font License (`assets/fonts/OFL.txt`).
