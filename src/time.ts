// Lengths of time in words.
/** A length of time: 4:05, or 2 h 14 min once it is over an hour. */
export const clock = (seconds: number) => seconds >= 3600 ? `${Math.floor(seconds / 3600)} h ${Math.floor(seconds / 60) % 60} min` : `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
/** How long something takes, in words: 40 min, 6 h. */
export const span = (seconds: number) => seconds < 60 ? `${Math.ceil(seconds)} s` : seconds < 3600 ? `${Math.ceil(seconds / 60)} min` : clock(seconds).replace(' 0 min', '');
