import { describe, expect, it } from 'vitest';
import { COMMANDS } from '@ci/sim';
import { matchVoice, voiceSupported } from '../src/voiceCommands';

describe('voice commands', () => {
  it('turns what an officer would shout into the right order', () => {
    const cases: [string, string | null][] = [
      ['Police! Show me your hands!', 'hands'],
      ['Hands up!', 'hands'],
      ['Step out of the vehicle', 'out'],
      ['Get out of the car now', 'out'],
      ['Get out of here, go', 'leave'],
      ['Put your hands behind your back', 'behind'],
      ['Hands on the steering wheel', 'wheel'],
      ['Turn off the engine', 'engine'],
      ['Get on the ground!', 'ground'],
      ['Get down on your knees', 'knees'],
      ["Don't move!", 'stop'],
      ['Drop the gun!', 'drop'],
      ['Turn around', 'turn'],
      ['License and registration please', 'license'],
      ['Run his license', 'runLicense'],
      ['Run that plate', 'plate'],
      ['Requesting backup', 'backup'],
      ['Back up!', 'getBack'],
      ['I need an ambulance', 'ems'],
      ['Shots fired shots fired', 'shotsFired'],
      ["You're under arrest", 'arrest'],
      ['Do you have any weapons on you?', 'weapons'],
      ['Calm down, relax', 'calm'],
      ['I am writing you a ticket', 'ticket'],
      ['Copy, en route', 'answer'],
      ['Come here', 'comeHere'],
      ['the sky is purple', null],
      ['nice weather tonight', 'ask:chat:small'],
      ['where are you headed tonight', 'ask:going'],
      ['thank you for your cooperation', 'ask:chat:thanks'],
      ['you idiot', 'ask:chat:insult'],
      ['', null],
    ];
    for (const [said, want] of cases) expect(matchVoice(said), said).toBe(want);
  });

  it('only names orders that exist', () => {
    for (const said of ['hands up', 'run the plate', 'pat you down', 'handcuffs'])
      expect(Object.keys(COMMANDS)).toContain(matchVoice(said));
  });

  it('says when the browser has no speech recognition (tests run without one)', () => {
    expect(voiceSupported()).toBe(false);
  });
});
