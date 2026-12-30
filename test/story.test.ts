import { CREW_FILM, FILM } from '../src/flight.ts';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CORPS, type CorpId } from '../src/data.ts';
import { makeGame } from '../src/game.ts';
import { newState } from '../src/state.ts';
import { STEPS } from '../src/story.ts';
import { Bot } from './bot.ts';

for (const corp of Object.keys(CORPS) as CorpId[]) {
  test(`the whole story can be played with ${CORPS[corp].name}, from landing to Horizon Zero`, () => {
    const bot = new Bot(makeGame(newState(corp)));
    bot.wait(FILM.end + 1);
    bot.gather({ iron: 4 });
    bot.goHome();
    bot.build('solar');
    bot.build('oxygen');
    bot.reload();
    bot.build('habitat');
    bot.build('workshop');
    bot.make('pack');
    bot.build('depot');
    bot.make('rover');
    bot.make('arm');
    bot.board();
    bot.gather({ iron: 30, silica: 15, titan: 12 });
    bot.reload();
    bot.build('pad');
    bot.wait(CREW_FILM.end + 2);
    assert.equal(bot.g.s.crew, 4);
    assert.equal(STEPS[bot.g.s.step].title, 'Find the signal');
    bot.board();
    bot.visitZero();
    assert.equal(STEPS[bot.g.s.step].title, 'Veyra is yours');
    assert.equal(bot.blackouts, 0);
    console.log(`  ${CORPS[corp].name}: ${Math.round(bot.g.s.played / 60)} minutes of play`);
  });
}
