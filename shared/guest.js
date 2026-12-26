// v1.81.0: made-up names for players without a CrazyGames account (nothing typed by players is shown to others there).
const A = ['Turbo', 'Speedy', 'Bouncy', 'Muddy', 'Sunny', 'Zippy', 'Rolling', 'Lucky', 'Brave', 'Sleepy', 'Dizzy', 'Mighty', 'Swift', 'Jolly', 'Wobbly', 'Super'];
const B = ['Mango', 'Panda', 'Tiger', 'Coconut', 'Pickle', 'Rocket', 'Gecko', 'Waffle', 'Otter', 'Pepper', 'Comet', 'Noodle', 'Falcon', 'Biscuit', 'Turtle', 'Lemon'];
export const guestName = (rng = Math.random) => A[Math.floor(rng() * A.length)] + B[Math.floor(rng() * B.length)] + Math.floor(rng() * 90 + 10);
