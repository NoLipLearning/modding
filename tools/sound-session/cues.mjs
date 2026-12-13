// The recording-session cue list. One source of truth: `tools/sound-session.mjs script` prints the
// read-aloud script from it and `tools/sound-session.mjs split` cuts the recording by it.
// Cue numbers are fixed by the order below. Never reorder; only add at the end of a part or a new part.
//
// Each cue: [name, takes, priority, voice, where the game uses it, how to perform it]
//   name      the sound's file name in packages/client/public/sfx/ (name_1.m4a, name_2.m4a ...)
//   priority  1 = must have, 2 = nice to have, 3 = bonus
//   voice     who should do it, so the takes get different people
export const PARTS = [
  { id: 'A', title: 'Hits, pain and dying', blurb: 'Warm-up. Keep it gentle for the first few, your voice is cold.' },
  { id: 'B', title: 'Tased, scared, surrendering, cuffed, fighting, dogs', blurb: 'The comedy core. Commit to the bit.' },
  { id: 'C', title: 'Big screams, the horde, the crowd and prop sounds', blurb: 'Loud stuff last so you do not wreck your voice early. Water break first.' },
];

const rows = {
  A: [
    ['hit_grunt_light', 4, 1, 'anyone', 'A punch or baton hit lands on a suspect', 'Short "oof" like someone poked your stomach. Not a scream. Under half a second.'],
    ['hit_grunt_heavy', 4, 1, 'deep voice', 'A hard hit, fist or door slam into a person', 'Big meaty "UNNGH". Push air out of your belly like you got folded in half.'],
    ['hit_yelp_sharp', 4, 1, 'high voice', 'A graze, a bean bag, a slap', 'Quick surprised "OW!" or "YIP!" Like you stepped on a Lego.'],
    ['pain_deep_man', 3, 1, 'deep voice', 'Suspect hurt, generic', 'Low pained "aaahhh, ow, ow". Like stubbing your toe on a bed frame at 3 am. About 1 second.'],
    ['pain_high_voice', 3, 1, 'high voice or woman', 'Suspect hurt, generic', 'Higher pitched "ow ow OW". Real, not cartoon.'],
    ['pain_old_wheeze', 2, 2, 'anyone doing an old person', 'Elderly suspect hit', 'Grandpa voice: "oh, my back, my BACK". Wheezy and cracking.'],
    ['winded_gasp', 3, 1, 'anyone', 'Wind knocked out of someone', 'Gasp IN like a fish pulled out of water: "HHHK... hhh... hhh". No words.'],
    ['shot_gasp', 4, 1, 'anyone', 'A suspect is shot', 'Sudden shocked in-breath plus tiny "huh?!". Like you just realised you are shot. Under 1 second.'],
    ['shot_cry', 3, 1, 'anyone', 'A suspect is shot and still up', 'Panicked "I\'M SHOT! I\'M SHOT?! OH GOD I\'M SHOT!" Mix real fear with a dumb little voice crack.'],
    ['dying_groan', 3, 1, 'deep voice', 'Suspect goes down and is dying', 'Long sinking groan, 2 to 3 seconds. Start loud, fade to nothing. Do not laugh, it is funnier straight.'],
    ['dying_deflate', 2, 2, 'anyone', 'Last breath', 'A sad slow raspberry-sigh like a balloon going down: "pbbbbbbbt... hhhh". Final.'],
    ['fall_flop', 3, 2, 'anyone', 'A person falls or drops', 'Short "HUH!" or "oof" as if you tripped and hit the floor. Under half a second.'],
    ['pain_ow_ow_ow', 2, 2, 'anyone', 'Pain combos, tripping, tackles', 'Fast "ow ow ow ow ow ow" like hopping on one foot on hot sand. 2 seconds.'],
    ['officer_hurt', 3, 1, 'deep voice', 'The player or a partner is hit', 'Officer takes a hit: tough "UGH!" that tries to sound cool and fails. Short.'],
    ['officer_effort', 3, 2, 'deep voice', 'Tackling, kicking doors, running', 'Effort grunt: "HUP!", "HRRGH!", "HUNH!". Like lifting a couch.'],
    ['partner_shot_me', 3, 1, 'anyone', 'Friendly fire: partner shot by mistake', 'Disbelieving "YOU SHOT ME?!" in the highest cracked voice you have. Do the words here, it is the joke.'],
    ['pain_stub_toe', 2, 3, 'anyone', 'Misc pain: vehicles, falls', 'Full 3 second stub-your-toe scream with hissing through teeth: "SSSSSSHHHIIIT" (bleep not needed, say "shoot" if you prefer).'],
  ],
  B: [
    ['taser_scream_short', 4, 1, 'anyone', 'Suspect tased (start of the zap)', 'Short electrocuted "AAAGH!" Tap your chest or flutter your fingers on your throat while you scream so it wobbles. About 1 second.'],
    ['taser_scream_long', 3, 1, 'anyone', 'The full 2 to 3 second tase', 'One long wobbling "AAAAAAAAAHHHHHH" with a vibrato. Tap your throat the whole time. Two or three rises and falls.'],
    ['taser_stutter', 3, 1, 'anyone', 'Suspect while the taser buzzes', 'Teeth-chatter shakes: "b-b-b-b-b-b-b-bzzzt" or "ah-ah-ah-ah-ah-ah". Shake your jaw with a finger. 1.5 seconds.'],
    ['taser_whimper', 3, 2, 'anyone', 'Right after the zap ends', 'Wobbly "mmmmnh... hhhn... hnnn" like a dog that got scolded. Weak.'],
    ['taser_drool', 2, 2, 'anyone', 'Slumped after the tase', 'Slack-jawed tired "hhhhhh... bleh... huuuh". Let your lips flap.'],
    ['taser_mama', 3, 1, 'anyone', 'Suspect shouts for mom while tased', 'Cry for your mother, wobbling the whole word: "MOOOOMMAAAAAAA!" Make each take sillier.'],
    ['taser_fart', 2, 3, 'anyone', 'Tased suspect loses control (sold as a rare gag)', 'A long wet raspberry/whoopee fart blown on your arm or lips. 1 to 1.5 seconds. You know why you are here.'],
    ['surrender_wail', 3, 1, 'anyone', 'Suspect gives up and begs', 'Begging "OKAY OKAY OKAY I GIVE UP I GIVE UP" with a rising whine. Hands in the air voice.'],
    ['surrender_sob', 3, 1, 'anyone', 'Suspect cries when caught', 'Proper wet sobbing with hiccup breaths. 2 seconds. Sniff at the end.'],
    ['surrender_ugly_cry', 2, 2, 'anyone', 'Dramatic arrests', 'Over-the-top blubbering like a toddler dropped an ice cream: "WAAAAAH, I WAS GONNA PAY IT BAAACK".'],
    ['surrender_excuse', 3, 2, 'anyone', 'Suspect talks himself out of it (voice joke)', 'Say ONE short dumb excuse each take, whatever pops into your head. Example: "It is not my meth, it is my cousin\'s meth!" Keep it under 3 seconds.'],
    ['fear_gasp', 4, 1, 'anyone', 'Suspect sees the gun, civilians see trouble', 'Sharp in-breath "HAH!" Big eyes. Half a second.'],
    ['fear_squeal', 3, 1, 'high voice', 'Civilians panic, suspects ducking', 'Tiny high squeal "EEEEK!" like you saw a spider. Under 1 second.'],
    ['fear_whimper', 3, 2, 'anyone', 'Scared suspect on the ground', 'Quiet "nnnnh... nnnh... please" with a shaky breath. Real.'],
    ['fear_nervous_laugh', 3, 1, 'anyone', 'Suspect lies and gets caught', 'High nervous laugh "heh heh heh... heh... hehh". Trying to act chill and failing. 2 seconds.'],
    ['fear_hyperventilate', 2, 2, 'anyone', 'Panic attack at the traffic stop', 'Fast breathing in and out "hh-hh-hh-hh-hhh" with a squeak at the top. 3 seconds.'],
    ['cuffed_sigh', 3, 1, 'anyone', 'Cuffs go on', 'Long defeated sigh: "hhhhhhhh, fiiine". Then a tiny sniff.'],
    ['cuffed_complain', 3, 2, 'anyone', 'Cuffed suspect mutters', 'Grumble through closed lips "mrrr rrrph hrrrm" like a toddler told to wait.'],
    ['cuffed_tantrum', 3, 1, 'anyone', 'The cuffed tantrum (1 in 20 suspects spins)', 'Furious little scream: "THIS IS SO UNFAAIIIR!" Stamp your foot while you do it. 2 seconds.'],
    ['cuffed_spin_wheee', 3, 1, 'anyone', 'The spinning tantrum gag', 'Dizzy happy "WHEEEEEEEE" going up and down like you are on a carousel, ending in "ohhh no, I am gonna puke". 3 seconds.'],
    ['resist_grunt', 4, 1, 'anyone', 'Suspect fights the cuffs or the pat-down', 'Struggling "MMNH! NNGH! HRRG!" Short bursts of effort, like pushing a stuck door.'],
    ['pinned_muffle', 3, 2, 'anyone', 'Suspect pinned face down', 'Muffled complaining "mmmph mmph MMPH" with your hand over your mouth. Squished face.'],
    ['punch_effort', 4, 1, 'anyone', 'Suspect throws a punch (fists)', 'Swing grunt: "HYAH!", "HUP!", "HRRAH!" Fast, one syllable. Throw a punch in the air as you do it.'],
    ['punch_taken', 3, 1, 'anyone', 'Suspect eats a punch', 'Cheek-flap "bwuh!" like someone slapped your face from the side. Wobble your lips with your hand.'],
    ['brawl_roar', 3, 2, 'deep voice', 'Brawls, horde fights', 'Chest-puffing "RAAAAAAH!" like a dad at a barbecue arguing about grilling. 1.5 seconds.'],
    ['dizzy_stagger', 2, 2, 'anyone', 'Stunned after a hit', 'Woozy "whoa... whoooa... woah-oh" wobbling up and down.'],
    ['dog_bitten_scream', 3, 1, 'anyone', 'K9 bites a suspect', 'High scared scream "AAAAAAH! GET IT OFF ME GET IT OFF!" Make it short and panicked, 1.5 seconds.'],
    ['dog_growl', 3, 1, 'deep voice', 'K9 warns a suspect', 'Do the dog: low throaty "grrrrrrrrr" in the back of your throat. Mean.'],
    ['dog_bark', 4, 1, 'anyone', 'K9 barks', 'A deep, serious "WOOF!" and a sharper "RUFF!". One bark per take, hard attack.'],
    ['dog_whine', 2, 2, 'anyone', 'K9 is called back', 'Whiny nose "ee-ee-eeeeh" like a sad puppy. Through your nose.'],
    ['dog_pant', 2, 3, 'anyone', 'K9 idle', 'Fast open-mouth dog pant "hah-hah-hah-hah-hah" for 3 seconds.'],
  ],
  C: [
    ['scream_man_big', 4, 1, 'deep voice', 'Big panic: shot at, car about to crash', 'Full lung scream "AAAAAAAAAAAH!" 2 to 3 seconds. Mic at arm\'s length (see recording tips).'],
    ['scream_woman_big', 4, 1, 'high voice or woman', 'Civilian screams', 'Proper horror-movie scream, 2 to 3 seconds. Mic at arm\'s length.'],
    ['scream_man_girly', 3, 1, 'deep voice', 'Tough guy panics (comedy)', 'A big man screaming extremely high, like a kettle, and then cracking. 2 seconds. The funnier the better.'],
    ['scream_burst', 4, 1, 'anyone', 'Very short startled scream', 'Short sharp "AH!" or "AAH!" under half a second. Cut it off like a door slammed on it.'],
    ['scream_distant', 2, 2, 'anyone', 'Someone screaming far down the street', 'Scream at the mic from 3 or 4 steps away, or into the next room with the door cracked. Quiet, wooden, far.'],
    ['scream_falling', 3, 2, 'anyone', 'Someone falls off a roof or flies off a car', 'Wilhelm-style falling scream: loud "AAAAAAaaaaaah" that gets quieter and ends in a tiny "oof". 3 seconds. Turn your head away at the end.'],
    ['scream_long_breath', 2, 2, 'anyone', 'Long drawn-out horror', 'One long 5 second scream, take a gasp in the middle and keep going.'],
    ['scream_cartoon', 3, 2, 'anyone', 'Over-the-top comedy deaths', 'Cartoon scream with the voice going up and down like a slide whistle: "EEEEEEEOOOOOWWWAAAAAAAA!".'],
    ['scream_demon', 2, 3, 'deep voice', 'Horde boss moments', 'Low guttural growl-scream, throat torn: "RAAAAAAARGHHH". Do not hurt your throat. Short.'],
    ['scream_crack', 2, 2, 'anyone', 'Voice breaks', 'A scream that cracks and runs out of voice halfway: "AAAAAAAA-hkkk... aaah..."'],
    ['horde_groan', 4, 1, 'anyone', 'Horde mode enemies, idle', 'Slow shambling "uuuuurrrrrrgghhhh". Drop your jaw and let it drag.'],
    ['horde_roar', 3, 1, 'deep voice', 'Horde charging', 'Angry mob roar "RAAAAAAAAAH!" Loud, 1.5 to 2 seconds.'],
    ['horde_screech', 3, 2, 'high voice', 'Fast horde runner', 'High nasty scream "EEEEEEEEEEEE!" like a rusty gate. Shrill.'],
    ['horde_gurgle', 3, 2, 'anyone', 'Horde mode, wounded', 'Wet gurgle: blow bubbles in a glass of water, or "grrrlllgggl" with spit in your throat.'],
    ['horde_taunt', 3, 2, 'anyone', 'Horde mode, shouted at the player', 'Drunk mob shout: "GET HIM!", "HEEEY!", "OVER HERE!" One short shout per take.'],
    ['crowd_gasp', 3, 1, 'group of 3 or more', 'Crowd sees a shooting or a big crash', 'Everyone gasps in together: a big "OOOOHHH!" Start at the same time. 1 second.'],
    ['crowd_panic', 3, 1, 'group of 3 or more', 'Crowd flees a gunfight', 'Everyone screams and shouts different things "RUN! GUN! AAAAAH! OH MY GOD!" Messy, 4 seconds.'],
    ['crowd_ooh', 3, 1, 'group of 3 or more', 'Crowd sees a fight or a tase', 'Bar-fight "OOOOOH!" that goes up in pitch, like "he got him good".'],
    ['crowd_cheer', 2, 2, 'group of 3 or more', 'Crowd cheers an arrest', 'Group whoop and clap "WOOOO!" 2 to 3 seconds. Include some clapping.'],
    ['crowd_boo', 2, 2, 'group of 3 or more', 'Crowd boos the cops', 'Deep long "BOOOOO" and a few yelled "SHAME!".'],
    ['crowd_murmur', 3, 2, 'group of 3 or more', 'Onlookers around a scene (bed sound)', 'Quiet nervous murmuring for 8 seconds, everyone talking low and overlapping. Words do not matter, no clear sentences.'],
    ['crowd_laugh', 2, 2, 'group of 3 or more', 'Crowd laughing at a suspect', 'Group laugh that starts with one person and spreads. 4 seconds.'],
    ['slap_face', 4, 1, 'anyone', 'A slap or backhand', 'Slap your own thigh hard, close to the mic, or slap a friend\'s back. Crisp.'],
    ['slap_chest', 3, 2, 'anyone', 'Body thumps, shoves', 'Hand flat on your chest or belly, slap hard. Deeper and thuddier than the face slap.'],
    ['melon_punch', 3, 1, 'anyone', 'Bullet or blow into a body (gore layer)', 'Punch a melon or a cabbage, or a wet sponge on a table, or a rolled wet towel against a wall. Squishy crunch. Wrap it in plastic bag first.'],
    ['celery_snap', 4, 1, 'anyone', 'A bone breaking', 'Snap a celery stick or a raw carrot close to the mic. Louder is better. A dry twig works.'],
    ['wet_squelch', 4, 1, 'anyone', 'Blood and gore layer', 'Squeeze a wet sponge or squelch ketchup out of a bottle. Or push your hand into a bowl of cold pasta.'],
    ['wet_splat', 3, 2, 'anyone', 'Blood splash', 'Drop a wet towel or a handful of cooked pasta onto the floor from waist height.'],
    ['keys_jingle', 3, 2, 'anyone', 'Cuffs, keys, belts', 'Jingle a bunch of keys slowly and then shake them hard. 2 seconds.'],
    ['zip_tie', 2, 3, 'anyone', 'Cable-tie style cuffs (backup sound)', 'Pull a zip tie or a long Velcro strip slowly and then fast.'],
    ['taser_crackle', 3, 1, 'anyone', 'The taser zap itself', 'Click a long-neck BBQ lighter very fast near the mic, or crumple a crisp packet. Dry electric crackle, 1.5 seconds.'],
    ['siren_mouth', 2, 2, 'anyone', 'Joke siren, pursuit gags', 'Mouth the siren: "WEEE-OOO, WEEE-OOO, WEEE-OOO". Up and down, 3 seconds. Do it badly on purpose.'],
    ['radio_chirp_on', 3, 2, 'anyone', 'Shoulder radio key-up', 'Mouth the radio key click: "kkssht!" Short. Then lean away a bit, we will filter it.'],
    ['radio_chirp_off', 3, 2, 'anyone', 'Shoulder radio key-down', 'Mouth the end-of-transmission "chk-shhhhh". A short hiss at the end.'],
    ['mouth_pew', 3, 3, 'anyone', 'Silly bullet whiz', 'Mouth a cartoon bullet whizz: "PYEEEEEW!" passing by. Move your head left to right.'],
    ['mouth_boing', 2, 3, 'anyone', 'Rubber gags', 'Boing with a finger on your cheek or a twanged ruler on a desk.'],
    ['fart_whoopee', 3, 3, 'anyone', 'Gag layer: hostile suspects', 'Raspberry on your arm. Different lengths: tiny, medium, long and disappointed.'],
    ['pat_down_giggle', 2, 3, 'anyone', 'Pat-down card: ticklish suspect', 'Ticklish giggling while someone pats your ribs: "hee hee stop that, hee hee, that tickles".'],
    ['sneeze_cough', 3, 3, 'anyone', 'Idle noises, sick suspects', 'Do a big sneeze and a rough smoker\'s cough. One per take, alternate.'],
    ['burp_big', 3, 3, 'anyone', 'Drunk suspects', 'Long wet burp followed by "scuse me". Swallow air for the best result.'],
    ['drunk_hiccup', 3, 3, 'anyone', 'Drunk suspects', 'Hiccup then slurred "whoops... heh". Short.'],
  ],
};

let n = 0;
export const CUES = [];
for (const part of PARTS) {
  for (const [name, takes, priority, voice, use, how] of rows[part.id]) {
    CUES.push({ cue: ++n, part: part.id, name, takes, priority, voice, use, how });
  }
}

/** Cues in the order they are spoken, optionally filtered (parts is an array of ids, maxPriority a number). */
export function plan({ parts, maxPriority, maxTakes } = {}) {
  const cues = CUES.filter((c) => (!parts || parts.includes(c.part)) && (!maxPriority || c.priority <= maxPriority)).map((c) => (maxTakes ? { ...c, takes: Math.min(c.takes, maxTakes) } : c));
  const takes = [];
  for (const c of cues) for (let t = 1; t <= c.takes; t++) takes.push({ ...c, take: t });
  return { cues, takes };
}
