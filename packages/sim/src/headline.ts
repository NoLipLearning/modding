import type { Review } from './review';
import { hashSeed } from './modifiers';

/**
 * The fake local-news card on the review: a headline and a subhead written from what happened.
 * A pure function of the review (its call, seed, outcome, grade, force and bystanders), so the
 * same call always gets the same story and every peer sees it. Satire of the institution, never
 * of the person: the punchline is the paperwork.
 */

export const PAPER = 'The Daily Disclaimer';
export const PAPER_MOTTO = 'All the news that fits the press release';

export type Headline = { paper: string; bucket: Bucket; headline: string; sub: string };
type Item = readonly [headline: string, sub: string];

export type Bucket =
  | 'officerDown'
  | 'civKilled'
  | 'bystanderShot'
  | 'bystanderTased'
  | 'bystanderSprayed'
  | 'badShootDead'
  | 'badShoot'
  | 'goodShootDead'
  | 'goodShoot'
  | 'fled'
  | 'dead'
  | 'injured'
  | 'taser'
  | 'civHurt'
  | 'clean'
  | 'cuffedRough'
  | 'cuffed'
  | 'aid'
  | 'talked'
  | 'call'
  | 'mod'
  | 'generic';

const POOLS: Record<Exclude<Bucket, 'call' | 'mod'>, readonly Item[]> = {
  officerDown: [
    [
      'Fallen Officer Honored With Moment of Silence and Mandatory Survey',
      'The survey asks how the moment of silence made you feel, from one to five.',
    ],
    [
      'Department Observes Moment of Silence, Then Moment of Paperwork',
      'The officer is down. The union has scheduled a webinar.',
    ],
    [
      'Colleagues Mourn; HR Offers Grief Seminar With Pizza',
      'Attendance is mandatory. The pizza is not guaranteed.',
    ],
    [
      'Officer Lost in the Line of Duty, Parking Spot Reassigned by Friday',
      'The department takes this very seriously, in writing, in triplicate.',
    ],
  ],
  civKilled: [
    [
      'Paid Leave PD Regrets the Incident, Specifically the Footage',
      "A spokesperson asked that the public 'wait for all the facts,' which are being edited.",
    ],
    [
      "Bystander Killed; Department Expresses 'Deep Concern' in Font Size 8",
      'A statement was drafted before the call even ended.',
    ],
    [
      'Tragedy at the Scene; Press Release Already Approved',
      "Legal says the word 'regret' is available at a premium.",
    ],
    [
      "Officials 'Reviewing the Footage,' Mostly the Part That Helps",
      'The camera, reportedly, was also having a night.',
    ],
  ],
  bystanderShot: [
    [
      "Paid Leave PD Clarifies Bystander Was 'Near the Situation'",
      'Being near the situation is, legally speaking, a choice.',
    ],
    [
      'Officer Shoots Bystander; Department Stunned the Gun Went Off',
      "'Training covers that,' says training, not looking up.",
    ],
    [
      'Wrong Person Hit, Right Person Handed a Pamphlet',
      'The pamphlet is titled "Aim: A Beginner\'s Guide."',
    ],
    ['Department Unveils Bold New Policy: Aim Better', 'The policy runs one line and is already late.'],
    [
      'Civilian Shot in Error; Error Placed on Paid Leave',
      'The civilian, reached for comment, was in surgery.',
    ],
  ],
  bystanderTased: [
    [
      'Local Resident Tased While Holding Burrito; Burrito Survives',
      'The burrito has asked for privacy and a fresh tortilla.',
    ],
    [
      'Bystander Tased, Taser Cites Honest Mistake',
      "'It was a very crowded sidewalk,' said a taser, in a statement.",
    ],
    [
      'Neighbor Receives Free Taser Demo, Declines to Review',
      'The product received one star and a stern look.',
    ],
    [
      'Passerby Learns What Taser Feels Like; Reviews Poor',
      "'Would not recommend,' said the passerby, from the sidewalk.",
    ],
  ],
  bystanderSprayed: [
    [
      "Bystander Pepper-Sprayed, Calls It 'Seasoning Gone Wrong'",
      'Officials insist it was the onions. There were no onions.',
    ],
    [
      'Bystander Weeps at Scene; Department Blames Allergy Season',
      'The season, a spokesperson noted, is "always."',
    ],
    [
      'Innocent Face Gets Full Spice Treatment',
      'The department has apologized, via a form, which also stings.',
    ],
  ],
  badShootDead: [
    [
      'Department Releases Footage, Mostly of the Ceiling',
      "Officials say the important part 'happened just off-camera, as is tradition.'",
    ],
    [
      "Suspect Dies; Department Issues Statement Using the Word 'Unfortunate' Eleven Times",
      'Review board promises a swift review, by next fiscal year.',
    ],
    [
      'Shots Fired Without Threat; Department Convenes a Meeting About a Meeting',
      'A committee will form a subcommittee to study the committee.',
    ],
    [
      'Fatal Shooting Ruled "Outside Policy"; Policy Surprised to Be Mentioned',
      'The officer was handed a pen and a very long form.',
    ],
  ],
  badShoot: [
    [
      'Paid Leave PD Officer Fires Weapon, Begins Vacation',
      "Colleagues called the timing 'suspicious' and also 'well-earned.'",
    ],
    [
      "Officer Cleared of Wrongdoing by Officer's Best Friend",
      "The friend, also an officer, called the review 'thorough-ish.'",
    ],
    [
      'Department Places Officer On Paid Leave, Officer Thrilled',
      "Pool access during leave is 'a perk, not a policy.'",
    ],
    [
      'Rounds Fired, Questions Asked, Answers Pending Until Retirement',
      'The answers are expected shortly after the pension.',
    ],
    [
      'Officer Used Force Before Reading the Room; Room Unavailable for Comment',
      'The room has retained a very good lawyer.',
    ],
    [
      'Internal Affairs Opens Case, Closes Blinds',
      "'We have concerns,' said somebody staring into a spreadsheet.",
    ],
    [
      'Shots Fired, Policy Not Consulted',
      'The policy was in the car. The car was in the shop. The shop was closed.',
    ],
  ],
  goodShootDead: [
    [
      'Armed Suspect Down; Department Says Procedure Followed, Nobody Happy',
      'Everyone present agrees it went exactly as the manual says. Nobody enjoyed the manual.',
    ],
    [
      'Justified Shooting Ruled Justified; Paperwork Is the Real Casualty',
      'Forms were reportedly filed in three colors.',
    ],
    [
      'Review Finds Force Reasonable; Review Itself Reasonable, Also Slow',
      'The review took longer than the call, and the call took a while.',
    ],
  ],
  goodShoot: [
    [
      'Officer Hits Exactly What They Aimed At; Range Instructor Weeps',
      'The instructor has asked to keep the casings for the mantel.',
    ],
    [
      'Officer Fires at Armed Suspect; Union Rep Sighs Quietly',
      'Force deemed within policy. Policy deemed very long.',
    ],
    [
      'Armed Threat Stopped; Report to Be Titled "Event"',
      "Dispatch has asked whether 'event' can be spelled differently.",
    ],
  ],
  fled: [
    [
      'Pursuit Called Off After Suspect Turns Onto a Street With a Hill',
      'The department does not do hills. It is in the contract.',
    ],
    [
      'Suspect Escapes on Foot; Officer Unable to Blame Shoes',
      'Department has pledged to look into the shoes anyway.',
    ],
    [
      "Suspect Runs Away, Department Describes It as 'Running'",
      "Accuracy praised. Arrests described as 'a future goal.'",
    ],
    [
      'Suspect at Large, Presumably Sitting Down Somewhere',
      'Police advise residents to check their couches, cautiously.',
    ],
    [
      "Foot Pursuit Ends in 'Cardio Reassessment'",
      "A spokesperson said everyone should 'probably start jogging.'",
    ],
  ],
  dead: [
    [
      'Paid Leave PD Mourns Loss of Life, and of Two Hours of Overtime',
      'The overtime is expected to be approved anyway.',
    ],
    [
      'Call Ends in a Death; Department Offers Thoughts, Prayers and a Template',
      'The template is attached. Please do not reply-all.',
    ],
    [
      'Fatal Incident Under Review; Review Under Review',
      'The review of the review is expected to be reviewed.',
    ],
  ],
  injured: [
    [
      'Hospital Bills Department; Department Bills Suspect; Suspect Bills Hospital',
      "Economists are calling it 'the circle of life.'",
    ],
    [
      'Suspect Taken to Hospital; Forms Follow in Triplicate',
      'The suspect arrived first. The forms are still in the lobby.',
    ],
    [
      'Ambulance Arrives Faster Than the Department Reply-All',
      "EMS praised for 'doing the job the email chain pretended to.'",
    ],
    [
      'Injured Suspect Gets Care; Paperwork Gets Admitted Too',
      'Both are in stable condition, and both are very long.',
    ],
  ],
  taser: [
    [
      'Taser Works Exactly as Advertised; Advertiser Surprised',
      'The company has asked to use the footage in a commercial.',
    ],
    ["Suspect Tased, Reviews Taser 'Shocking'", 'Customer service rating: one volt out of five.'],
    [
      "Taser Deployed; Officer Rates the Experience 'Very Brief'",
      'The suspect rated it higher, then lower, then sat down.',
    ],
    [
      'Suspect Electrified Into Cooperation',
      'Management says this is not the preferred method of onboarding.',
    ],
  ],
  civHurt: [
    [
      'Bystander Hurt; Department Offers Thoughts, Prayers and Validated Parking',
      'Parking is validated for up to two hours. Prayers have no limit.',
    ],
    [
      "Bystander Injured; Officials Promise a 'Robust Pamphlet'",
      'The pamphlet will be ready by the next incident.',
    ],
    [
      'Civilian Hurt in the Chaos; Department Calls It a Learning Opportunity',
      'The civilian called it something else, in a different font.',
    ],
  ],
  clean: [
    ['Paid Leave PD Shift Ends With Nobody on Paid Leave', "The union called it 'a worrying trend.'"],
    [
      'Officer Follows Training Exactly; Trainers Demand to Know Which Training',
      'An audit is underway. The training was never paid for.',
    ],
    [
      'Officer Completes Entire Call Without Incident, Department Investigates',
      'Investigators are baffled by the lack of an incident.',
    ],
    ['Calm Voice Defeats Situation; Training Budget Baffled', 'The budget says it did not pay for this.'],
    ['Nobody Hurt, Everybody Confused, Paperwork Thrilled', 'The paperwork asked to be framed and mounted.'],
    [
      'Officer Uses Words; Words Work; Department Wants to Know How',
      'A task force has been formed to repeat the experiment.',
    ],
    [
      'Peaceful Resolution Reported; Locals Check Calendars',
      'It is not a holiday. Residents say they are "cautiously suspicious."',
    ],
    [
      'Call Cleared With Zero Drama, Zero Rounds, Several Forms',
      'The forms were not clear about which zero was which.',
    ],
  ],
  cuffedRough: [
    [
      "Suspect Arrested Eventually; Process Described as 'Scenic'",
      'Several detours were taken, none of them planned.',
    ],
    [
      'Arrest Made After Several Detours and One Lecture',
      'The lecture was not requested and, per witnesses, not helpful.',
    ],
    [
      'Officer Gets There in the End, With Notes',
      'The notes were sent to a supervisor who wrote back, "Noted."',
    ],
  ],
  cuffed: [
    [
      'Arrest Goes by the Book; Book Found in Patrol Car, Unopened',
      'The book has been logged into evidence. It is still unopened.',
    ],
    [
      'Suspect Arrested; Everybody Home by Morning, Roughly',
      "The morning, a spokesperson said, 'was always the plan.'",
    ],
    [
      "Standard Arrest Described as 'Standard' by Standard Source",
      'The source stands by the standard. It is standing.',
    ],
    [
      'Suspect Taken In Without Incident, Pending Incident Report',
      'The report lists the incident as "a typical Tuesday."',
    ],
  ],
  aid: [
    [
      'Officer Performs CPR Correctly; Department Adds It to Recruiting Poster',
      "The new poster reads 'Sometimes We Do This.'",
    ],
    ['Officer Provides Aid; Union Proposes Rebrand of Aid', 'The new name is "Compassion-as-a-Service."'],
    ['Medics Arrive, Applaud Officer, Hold Invoice', 'The invoice was also applauded, then forwarded.'],
    [
      'Resident Found Safe on Floor, Claims to Live There Now',
      'Neighbor admits the floor looks comfortable.',
    ],
  ],
  talked: [
    [
      'Officer Talks Suspect Down; Suspect Talks Officer Onto a Podcast',
      'Episode one drops Thursday. It is three hours long.',
    ],
    [
      'Situation Resolved by Talking; Talking Declared Underfunded',
      'The council will discuss funding after lunch, which is next quarter.',
    ],
    [
      "Officer Leaves Scene Better Than Found, Cites 'Vibes'",
      "The department says 'vibes' are not a metric and asks for a metric.",
    ],
  ],
  generic: [
    [
      'Paid Leave PD Responds to Call; Call Holding Steady',
      'Further updates will follow once someone finds the pen.',
    ],
    [
      'Call Cleared; Department Reminds Public It Was a Call',
      'More details will follow, in a different format, to a different list.',
    ],
    [
      'Officer Responds to Incident; Incident Responds Back',
      'Both parties reached the end of the shift, eventually.',
    ],
    ['Police Handle Thing; Thing Handled, Mostly', "The department's statement was 'we handled it, ish.'"],
    ['Another Call Closed; Another Form Opened', "Sources say the form is 'the actual job.'"],
  ],
};

/** One or two per call type, for a call that ended without anything worse. */
const CALL_POOLS: Record<string, readonly Item[]> = {
  'traffic-stop': [
    ["Driver Cites 'Vibes' as Reason for 58 in a 35", 'The vibes have been issued a written warning.'],
    [
      'Man Explains He Was Only Speeding to Get Away From the Speeding',
      "The logic was described as 'circular, like the wheels.'",
    ],
    [
      "Route 9 Stop Ends; Officer Now Knows Driver's Entire Life Story",
      "The story includes a cousin, a casino and 'a whole thing with a goat.'",
    ],
    [
      "Driver Promises He Pays Officer's Salary; Officer Asks for a Raise",
      'Negotiations broke down over the taillight.',
    ],
  ],
  'domestic-3b': [
    [
      'Neighbor Hears Everything, Reports Everything, Wants Credit',
      'The neighbor keeps a log. The log has tabs and a dedicated color.',
    ],
    [
      'Couple Agrees on One Thing: Officer Should Leave',
      'Officer reports it was the most agreement of the year.',
    ],
    ['Third Disturbance This Year; Neighbor Starts New Tab in the Log', 'The tab is titled "Again."'],
    [
      'Plate Dies in Domestic Dispute; Plate Survived by Pieces',
      'Funeral arrangements will be made by a broom.',
    ],
  ],
  'bar-fight': [
    ['Anchor Bar Brawl Ends; Stool Declared Total Loss', 'It was not a good stool, but it was their stool.'],
    [
      'Closing Time Fistfight Settled Before Last Call, Barely',
      "Bartender requests that next time police 'pick one fight and stay.'",
    ],
    ['Two Men, One Spilled Drink, Zero Winners', 'The drink, however, is believed to have been delicious.'],
    [
      "Bartender Asks Police to 'Take Them Both,' Offers Receipt",
      'The receipt included a line for the stool.',
    ],
  ],
  shoplifter: [
    [
      'Man Detained Over Rotisserie Chicken; Chicken Declines to Comment',
      'Sources say the chicken was last seen near a lime.',
    ],
    [
      'Corner Store Theft Foiled; Lime Recovered Unharmed',
      'The lime has been returned to its family, the produce section.',
    ],
    [
      "'It Fell in the Bag,' Says Man; Bag Declines to Comment",
      "The bag, reached by phone, 'had a long day too.'",
    ],
    [
      'Loss Prevention Prevents Loss of One Sandwich',
      'The sandwich is expected to make a full recovery, on a shelf.',
    ],
  ],
  'welfare-check': [
    [
      "Elderly Man Found on Floor, Says He 'Was Just Resting'",
      'Neighbor says the floor is not a resting place. The floor disagrees.',
    ],
    [
      "Neighbor's Hunch Pays Off; Neighbor Pleased, Cat Indifferent",
      'The cat was asked for comment and was asleep.',
    ],
    ['Welfare Check Finds Welfare, Mostly', 'The "mostly" is under review and has a cane.'],
  ],
  'person-in-crisis': [
    [
      'Man Found Safe in Park After Sister Calls',
      'She called at five in the morning. He is with people who can help.',
    ],
    ['Officer and Man Talk by Pond Until Help Arrives', 'Nobody was hurt.'],
    ['Text Message Leads Police to Man in Park', 'A jogger stayed until he was found.'],
  ],
  'slumped-driver': [
    [
      'Driver Found Asleep at Wheel; Wheel Unharmed',
      'The wheel was unavailable for comment but looked relieved.',
    ],
    [
      "'I Was Resting My Eyes,' Says Man Whose Eyes Were Resting Loudly",
      'The eyes, per sources, were also snoring.',
    ],
    ['Parked Car Becomes Bedroom, Officer Becomes Alarm Clock', 'The alarm clock was rated "firm but fair."'],
  ],
  'gas-station-armed': [
    ['Man With Gun Tries to Buy Gum', 'He had the five dollars. That part checked out.'],
    ['Quik Fuel Clerk Still on Phone With 911', 'The call ended Thursday. She has not been told.'],
    [
      "Hold-Up at Quik Fuel Was 'Kind of a Joke,' Says Only Man Laughing",
      'The clerk says she did not laugh.',
    ],
  ],
  'barricaded-man': [
    [
      'Man Surrenders to Couch Defense; Couch Honored',
      'The couch will be awarded a small plaque and no cushion.',
    ],
    [
      'Standoff Ends Without Incident; Casserole Delivered Anyway',
      'The casserole was cold. The family was warm. A statement was issued.',
    ],
    ['Door Situation Resolved; Door Declines Comment', 'The door has asked for time to process, and a lock.'],
  ],
  'checkout-time': [
    [
      'Motel Guest Checks Out Three Days Late; Towels Not Recovered',
      'The Alibi Inn has introduced a checkout time, printed on a towel.',
    ],
    ['Bathroom Standoff Ends; Bathroom Reopens to Public', 'The tub has asked for privacy.'],
  ],
  'room-four': [
    [
      "Police Find Man in Room 4 Covered in Corn Syrup; Film 'Back on Schedule'",
      'The tape has been returned to the website it came from.',
    ],
    ['Welfare Check Interrupts Horror Film; Reviews Mixed', 'The officer has asked not to be credited.'],
  ],
  'motel-noise': [
    [
      'One Song, Three Hours, One Officer: Motel Karaoke Ends',
      'The machine has been returned to the pawn shop, which also declined it.',
    ],
    [
      'Alibi Inn Guests Report Silence; Some Miss the Key Change',
      'Room 3 is humming it. Room 3 cannot stop.',
    ],
  ],
  'stuck-at-crossing': [
    [
      'Driver Naps on Railroad Crossing; Train Takes the Long Way',
      'The 4:10 freight has filed a complaint, which is just a very long horn.',
    ],
    ['Sedan Removed From Tracks; Driver Asks if He Missed His Exit', 'He had. By about six hours.'],
  ],
  'end-of-the-pier': [
    [
      'Man at End of Pier Talked Back to Land',
      'The seagulls who gathered for the outcome have been asked to disperse.',
    ],
    ['Harbor Standoff Ends Quietly; Pier Remains Exactly as Long', 'The city has no plans to shorten it.'],
  ],
  'grill-incident': [
    [
      'Trailer Court Grill Dispute Ends; Burgers Declared a Total Loss',
      'Neighbours describe the patties as "evidence" and "still on fire".',
    ],
    [
      'Officer Confiscates Spatula at Sunset Trailer Court',
      'It has been booked into property, still greasy.',
    ],
  ],
  'bake-sale': [
    [
      'Church Bake Sale Brawl: Lemon Bars Remain Unaccounted For',
      'The congregation has forgiven everyone, except whoever took the lemon bars.',
    ],
    [
      'First Church of the Deductible Reopens Table; Prices Now Final',
      'Haggling over brownies is now a sin.',
    ],
  ],
  'unit-13': [
    [
      'Man Buys Storage Unit for $40; Unit Comes With Man',
      'U-Hide-It has added the words "no people" to its auction listings.',
    ],
    ['Storage Yard Dispute Ends; Lamp Released to Owner', 'Unit twelve has asked about its electric bill.'],
  ],
  'flamingo-violation': [
    [
      'HOA Demands Arrest Over 42 Flamingos; Officer Counts Them Twice',
      'The bylaws have been amended to define a flock.',
    ],
    ['Park Lane Flamingo Standoff Ends; Roof Flamingo Remains', 'Nobody has a ladder long enough.'],
  ],
  'test-drive': [
    [
      'Test Drive Ends After Three Days, One Traffic Stop',
      'Honest Dale has limited test drives to the block, and to one afternoon.',
    ],
    [
      'Driver Stopped With Dealer Balloons Still on Mirror',
      'The balloons have been returned to Dale. Deflated.',
    ],
  ],
  'aftermath-drive-through': [
    [
      'Driver Who Hit Building Asks for Large Fries',
      'The building does not have a drive-through. It does now.',
    ],
  ],
  'aftermath-flip-flops': [
    [
      'Suspect Flees Crash on Foot, in Flip-Flops, at Walking Pace',
      'Officers report the pursuit was "leisurely."',
    ],
  ],
  'aftermath-receipt': [
    [
      'Man Who Drove Into Building Requests Itemized Receipt',
      'The receipt has been laminated at his request.',
    ],
  ],
  'aftermath-gnomes': [
    [
      'Crashed Car Full of Garden Gnomes; Elm Heights Rejoices',
      'Forty gnomes are home. Several are not speaking to their owners.',
    ],
  ],
  'report-an-officer': [
    [
      'Man Reports Officer to Officer; Officer Takes Report',
      'The complaint has been filed in the drawer, which is the department.',
    ],
    ['Lobby Dispute Ends With Officer Waving Back', 'Sources confirm the wave was sincere. Mostly.'],
  ],
  'evidence-return': [
    [
      'Leaf Blower Returned to Police; Slot Remains Undefeated',
      'The evidence drop has been relabelled ENVELOPES, in larger letters.',
    ],
    [
      'Honest Thief Defeated by Mail Slot',
      "The department thanks him for his 'effort, if not his measurements.'",
    ],
  ],
  'noise-complaint': [
    [
      "Tuesday Rager Ends; DJ Mayhem Retires 'For Now'",
      'The fog machine has been returned to its rightful owner, a dentist.',
    ],
    [
      'Police Turn Down Bass; Neighbor Hears Own Thoughts for First Time in Days',
      'Her thoughts were mostly about the bass.',
    ],
  ],
  'drunk-disorderly': [
    [
      'Self-Appointed Bar Mayor Removed From Office',
      'Three marriages he performed are under review. One coat rack is not contesting.',
    ],
    [
      'Regular Escorted From The Anchor; Stool Keeps His Shape',
      'Staff say the stool "will never be the same".',
    ],
  ],
  'alley-prowler': [
    [
      'Headlamp Man Explains Car Doors Were "a Survey"',
      'The survey found most doors were locked, and one guitar.',
    ],
    ['Alley Prowler Stopped; Napkins Returned to Owner', 'The owner says the napkins were the least of it.'],
  ],
  'pump-dispute': [
    [
      'Four Dollars and Twelve Cents: A Standoff',
      'Pump three has not commented. Pump four sided with the customer.',
    ],
    [
      'Man Fights Gas Station Over a Penny; Penny Unavailable for Comment',
      'Experts say the penny is worth about a penny.',
    ],
  ],
  'park-streaker': [
    [
      'Man Found Blessing Ducks; Ducks Decline to Press Charges',
      'His jeans were recovered from the pond and placed into evidence, wetly.',
    ],
    ['Park Incident Ends With Pants', 'Witnesses describe the pants as "a relief".'],
  ],
  'hedge-feud': [
    [
      'Hedge Halved; Neighbors Still Not Speaking, Now Through Police',
      'A laminated survey made with a cat laser was entered into the record.',
    ],
    [
      'Park Lane Standoff Ends; Property Line Remains "Vibes-Based"',
      'Both parties have agreed to disagree, loudly.',
    ],
  ],
  'gamer-welfare': [
    [
      'Local Man Found Alive, Online',
      'His mother in Ohio has asked him to call. He has agreed to "after this match".',
    ],
    ['Welfare Check Ends in Vegetable', 'Paramedics report it was his first in three days.'],
  ],
};

const MOD_POOLS: Record<string, readonly Item[]> = {
  rain: [
    [
      'Rain Washes Away Evidence, Department Calls It "Natural Discretion"',
      'The rain has been offered a job in records management.',
    ],
  ],
  viral: [
    [
      'Arrest Footage Hits Two Million Views; Officer Asks About Monetization',
      'Legal says no. The comments say "ratio."',
    ],
  ],
  surplus: [
    [
      'Department Buys 400 Tasers, One Bullet; Calls It "A Pivot"',
      'Procurement insists the order form had a typo, and also a very good salesman.',
    ],
  ],
  audit: [
    [
      'Internal Affairs Audits Report, Finds It "Disturbingly Fine"',
      'Investigators have asked for a second report to compare it to.',
    ],
  ],
  fullMoon: [
    [
      'Full Moon Blamed for Everything, Including This',
      'The moon denies the allegations and asks for counsel.',
    ],
  ],
  heatwave: [
    [
      'Heat Wave Blamed; Officers Blame Heat Wave, Heat Wave Blames Officers',
      'Everyone agrees it was a very warm shift.',
    ],
  ],
  rookie: [
    [
      'Rookie Partner Narrates Entire Call; Nobody Asked',
      'The partner has since requested a performance review of the call.',
    ],
  ],
  budget: [
    ['Budget Cuts Leave One Magazine, One Mural', "The mural is 'very inspiring,' per the mural committee."],
  ],
  taser5: [
    [
      'Taser Runs at Five Percent; Officer Runs at Four',
      'The charger is in a drawer, in a different building.',
    ],
  ],
  fog: [['Dispatch Gets Address Mostly Right, Wrong in a Creative Way', "'It was close,' said a map."]],
  donut: [['Officer Clears Call Fast; Donuts Remain at Risk', 'The donuts, unaware, were sitting out.']],
  manual: [
    [
      'Officer Declines to Read Manual, Discovers Controls Anyway',
      "The manual, a spokesperson said, 'felt seen.'",
    ],
  ],
};

/** Which story the review tells, worst first. Pure function of the review. */
export function bucketOf(r: Review): Bucket {
  if (r.officerDown) return 'officerDown';
  if (r.civilians.some((c) => c.outcome === 'killed')) return 'civKilled';
  if (r.bystander === 'shot') return 'bystanderShot';
  if (r.bystander === 'tased') return 'bystanderTased';
  if (r.bystander === 'sprayed') return 'bystanderSprayed';
  const forced = r.shots > (r.pestShots ?? 0);
  if (r.unjustified > 0) return r.dead ? 'badShootDead' : 'badShoot';
  if (forced && r.dead) return 'goodShootDead';
  if (forced) return 'goodShoot';
  if (r.dead) return 'dead';
  if (r.fled) return 'fled';
  if (r.civilians.some((c) => c.outcome === 'hurt')) return 'civHurt';
  if (r.injured) return 'injured';
  if (r.tased) return 'taser';
  return 'clean';
}

const mix = (r: Review, key: string): number =>
  hashSeed(
    `${r.seed ?? 0}:${r.callId ?? ''}:${r.outcome}:${r.grade}:${r.score}:${Math.floor(r.duration)}:${key}`,
  );

/**
 * The headline for a finished call. A clean call splits between a line about the call itself,
 * a line about the shift's modifiers, and a line about how it went (a clean sweep, a rough
 * arrest, medical aid, a talk-down); anything worse gets its own story.
 */
export function headlineFor(r: Review): Headline {
  const bucket = bucketOf(r);
  if (r.news) return { paper: PAPER, bucket, headline: r.news[0], sub: r.news[1] };
  const item = (pool: readonly Item[], key: string): Item => pool[mix(r, key) % pool.length]!;
  const done = (b: Bucket, it: Item): Headline => ({ paper: PAPER, bucket: b, headline: it[0], sub: it[1] });
  if (bucket !== 'clean') {
    return done(bucket, item(POOLS[bucket as Exclude<Bucket, 'call' | 'mod' | 'clean'>], 'main'));
  }
  const roll = mix(r, 'kind') % 100;
  const mods = r.mods?.filter((m) => MOD_POOLS[m]) ?? [];
  if (mods.length && roll < 22) {
    const m = mods[mix(r, 'mod') % mods.length]!;
    return done('mod', item(MOD_POOLS[m]!, 'modline'));
  }
  const calls = CALL_POOLS[r.callId ?? ''];
  if (calls && roll < 62) return done('call', item(calls, 'callline'));
  // How it went.
  const forced = r.verdict.tone !== 'none';
  const o = r.outcome.toLowerCase();
  if (o.includes('medical') || o.includes('ems') || o.includes('hospital'))
    return done('aid', item(POOLS.aid, 'aid'));
  if (r.cuffed) {
    // Spray, fists or a tackle: no story about calm words, however good the grade.
    const how = forced
      ? 'cuffedRough'
      : r.grade === 'S' || r.grade === 'A'
        ? 'clean'
        : r.grade === 'B'
          ? 'cuffed'
          : 'cuffedRough';
    return done(how, item(POOLS[how], 'how'));
  }
  return r.score >= 70 && !forced
    ? done('talked', item(POOLS.talked, 'talk'))
    : done('generic', item(POOLS.generic, 'gen'));
}

/** Headlines any call can get, so they may not say whether the person is a man or a woman. */
export const SHARED_HEADLINES: readonly Item[] = [
  ...Object.values(POOLS).flat(),
  ...Object.values(MOD_POOLS).flat(),
];

/** Every headline the paper can run (for tests and the curious). */
export const ALL_HEADLINES: readonly Item[] = [...SHARED_HEADLINES, ...Object.values(CALL_POOLS).flat()];
