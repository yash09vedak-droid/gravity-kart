# v1.67.1: lessons play smoothly; the basics keeps opening until watched

Yash's recording (17 Dec, live v1.66.2): a lesson played its 3 s title sting slowly, then the picture froze until Skip; the basics lesson no longer opened on its own.

- **Lesson playback:** while a lesson covers the menu, the game stops drawing the 3D scene (`frame()` in client/game.js returns early when `introOpen()` and not in a race), so the video gets the graphics card. Before, the full menu scene kept rendering behind the video. Most likely cause of the freeze on Yash's laptop; headless Chrome plays smoothly with or without it, so confirm on the real laptop. The video files and the server's byte ranges were checked and are fine (the live file plays normally when opened directly).
- **Basics on open:** the basics lesson now opens every time Gravity Karts opens until it has been watched to the end once (`watched().has('basics')`, key `gk-lessons`). Skip, or a stalled video, no longer counts as seen. The old key `gk-basics-shown` is no longer used.
- Checked in a local browser: fresh visit opens the basics; Skip + reload opens it again; watching to the end shows the end screen and stops it opening; lessons play 8 s of video in 8 s.
- Ships together with v1.67.0 (Garage, Racing lines lesson), which was not yet deployed.
