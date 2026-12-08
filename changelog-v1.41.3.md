# v1.41.3 — new Bumpy Karts menu

Client only (nothing in `shared/` or `server/`).

- Bumpy Karts menu redone to the new design, in the existing orange/yellow colours: top bar (logo, Bumpy Karts chip, Play / Customize / Leaderboard / Settings, player chip), big tilted BUMPY KARTS title with tagline, four mode cards, a controls bar, and a Match Setup panel on the right (Arena Size, Shrinking Ring, Rounds to Win, Floor, Bot Difficulty, Bots stepper, Play Bumpy Karts, Play with Friends).
- All settings keep their old ids and saved values; bots now use − / + buttons (1 to 7).
- Only Classic Brawl exists. Last Kart Standing, Time Bump, Custom Arena, Customize and Leaderboard are placeholders that show a "Coming soon" message.
- Background is a rendered picture (`client/public/bumpy-menu-hero.jpg`, 114 KB): the stadium with a yellow propeller-hat Buddy and a red bumper car. Made by `art/bumpy_menu_hero.py`.
- Settings and the name chip open the same Settings box as the home screen.
- Phones: single column, mode cards scroll sideways, setting rows wrap.
