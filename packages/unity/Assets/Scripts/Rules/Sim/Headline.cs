// From packages/sim/src/headline.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Headline
    {
        public string paper;
        public string bucket;
        public string headline;
        public string sub;
    }

    public static class HeadlineRules
    {
        /// <summary>
        /// The fake local-news card on the review: a headline and a subhead written from what happened.
        /// A pure function of the review (its call, seed, outcome, grade, force and bystanders), so the
        /// same call always gets the same story and every peer sees it. Satire of the institution, never
        /// of the person: the punchline is the paperwork.
        /// </summary>
        public const string PAPER = "The Daily Disclaimer";

        public const string PAPER_MOTTO = "All the news that fits the press release";

        internal static readonly Table<List<List<string>>> POOLS = new Table<List<List<string>>> {
            ["officerDown"] = new List<List<string>> {
                new List<string> {
                    "Fallen Officer Honored With Moment of Silence and Mandatory Survey",
                    "The survey asks how the moment of silence made you feel, from one to five.",
                },
                new List<string> {
                    "Department Observes Moment of Silence, Then Moment of Paperwork",
                    "The officer is down. The union has scheduled a webinar.",
                },
                new List<string> {
                    "Colleagues Mourn; HR Offers Grief Seminar With Pizza",
                    "Attendance is mandatory. The pizza is not guaranteed.",
                },
                new List<string> {
                    "Officer Lost in the Line of Duty, Parking Spot Reassigned by Friday",
                    "The department takes this very seriously, in writing, in triplicate.",
                },
            },
            ["civKilled"] = new List<List<string>> {
                new List<string> {
                    "Paid Leave PD Regrets the Incident, Specifically the Footage",
                    "A spokesperson asked that the public 'wait for all the facts,' which are being edited.",
                },
                new List<string> {
                    "Bystander Killed; Department Expresses 'Deep Concern' in Font Size 8",
                    "A statement was drafted before the call even ended.",
                },
                new List<string> {
                    "Tragedy at the Scene; Press Release Already Approved",
                    "Legal says the word 'regret' is available at a premium.",
                },
                new List<string> {
                    "Officials 'Reviewing the Footage,' Mostly the Part That Helps",
                    "The camera, reportedly, was also having a night.",
                },
            },
            ["bystanderShot"] = new List<List<string>> {
                new List<string> {
                    "Paid Leave PD Clarifies Bystander Was 'Near the Situation'",
                    "Being near the situation is, legally speaking, a choice.",
                },
                new List<string> {
                    "Officer Shoots Bystander; Department Stunned the Gun Went Off",
                    "'Training covers that,' says training, not looking up.",
                },
                new List<string> {
                    "Wrong Person Hit, Right Person Handed a Pamphlet",
                    "The pamphlet is titled \"Aim: A Beginner's Guide.\"",
                },
                new List<string> {
                    "Department Unveils Bold New Policy: Aim Better",
                    "The policy runs one line and is already late.",
                },
                new List<string> {
                    "Civilian Shot in Error; Error Placed on Paid Leave",
                    "The civilian, reached for comment, was in surgery.",
                },
            },
            ["bystanderTased"] = new List<List<string>> {
                new List<string> {
                    "Local Resident Tased While Holding Burrito; Burrito Survives",
                    "The burrito has asked for privacy and a fresh tortilla.",
                },
                new List<string> {
                    "Bystander Tased, Taser Cites Honest Mistake",
                    "'It was a very crowded sidewalk,' said a taser, in a statement.",
                },
                new List<string> {
                    "Neighbor Receives Free Taser Demo, Declines to Review",
                    "The product received one star and a stern look.",
                },
                new List<string> {
                    "Passerby Learns What Taser Feels Like; Reviews Poor",
                    "'Would not recommend,' said the passerby, from the sidewalk.",
                },
            },
            ["bystanderSprayed"] = new List<List<string>> {
                new List<string> {
                    "Bystander Pepper-Sprayed, Calls It 'Seasoning Gone Wrong'",
                    "Officials insist it was the onions. There were no onions.",
                },
                new List<string> {
                    "Bystander Weeps at Scene; Department Blames Allergy Season",
                    "The season, a spokesperson noted, is \"always.\"",
                },
                new List<string> {
                    "Innocent Face Gets Full Spice Treatment",
                    "The department has apologized, via a form, which also stings.",
                },
            },
            ["badShootDead"] = new List<List<string>> {
                new List<string> {
                    "Department Releases Footage, Mostly of the Ceiling",
                    "Officials say the important part 'happened just off-camera, as is tradition.'",
                },
                new List<string> {
                    "Suspect Dies; Department Issues Statement Using the Word 'Unfortunate' Eleven Times",
                    "Review board promises a swift review, by next fiscal year.",
                },
                new List<string> {
                    "Shots Fired Without Threat; Department Convenes a Meeting About a Meeting",
                    "A committee will form a subcommittee to study the committee.",
                },
                new List<string> {
                    "Fatal Shooting Ruled \"Outside Policy\"; Policy Surprised to Be Mentioned",
                    "The officer was handed a pen and a very long form.",
                },
            },
            ["badShoot"] = new List<List<string>> {
                new List<string> {
                    "Paid Leave PD Officer Fires Weapon, Begins Vacation",
                    "Colleagues called the timing 'suspicious' and also 'well-earned.'",
                },
                new List<string> {
                    "Officer Cleared of Wrongdoing by Officer's Best Friend",
                    "The friend, also an officer, called the review 'thorough-ish.'",
                },
                new List<string> {
                    "Department Places Officer On Paid Leave, Officer Thrilled",
                    "Pool access during leave is 'a perk, not a policy.'",
                },
                new List<string> {
                    "Rounds Fired, Questions Asked, Answers Pending Until Retirement",
                    "The answers are expected shortly after the pension.",
                },
                new List<string> {
                    "Officer Used Force Before Reading the Room; Room Unavailable for Comment",
                    "The room has retained a very good lawyer.",
                },
                new List<string> {
                    "Internal Affairs Opens Case, Closes Blinds",
                    "'We have concerns,' said somebody staring into a spreadsheet.",
                },
                new List<string> {
                    "Shots Fired, Policy Not Consulted",
                    "The policy was in the car. The car was in the shop. The shop was closed.",
                },
            },
            ["goodShootDead"] = new List<List<string>> {
                new List<string> {
                    "Armed Suspect Down; Department Says Procedure Followed, Nobody Happy",
                    "Everyone present agrees it went exactly as the manual says. Nobody enjoyed the manual.",
                },
                new List<string> {
                    "Justified Shooting Ruled Justified; Paperwork Is the Real Casualty",
                    "Forms were reportedly filed in three colors.",
                },
                new List<string> {
                    "Review Finds Force Reasonable; Review Itself Reasonable, Also Slow",
                    "The review took longer than the call, and the call took a while.",
                },
            },
            ["goodShoot"] = new List<List<string>> {
                new List<string> {
                    "Officer Hits Exactly What They Aimed At; Range Instructor Weeps",
                    "The instructor has asked to keep the casings for the mantel.",
                },
                new List<string> {
                    "Officer Fires at Armed Suspect; Union Rep Sighs Quietly",
                    "Force deemed within policy. Policy deemed very long.",
                },
                new List<string> {
                    "Armed Threat Stopped; Report to Be Titled \"Event\"",
                    "Dispatch has asked whether 'event' can be spelled differently.",
                },
            },
            ["fled"] = new List<List<string>> {
                new List<string> {
                    "Pursuit Called Off After Suspect Turns Onto a Street With a Hill",
                    "The department does not do hills. It is in the contract.",
                },
                new List<string> {
                    "Suspect Escapes on Foot; Officer Unable to Blame Shoes",
                    "Department has pledged to look into the shoes anyway.",
                },
                new List<string> {
                    "Suspect Runs Away, Department Describes It as 'Running'",
                    "Accuracy praised. Arrests described as 'a future goal.'",
                },
                new List<string> {
                    "Suspect at Large, Presumably Sitting Down Somewhere",
                    "Police advise residents to check their couches, cautiously.",
                },
                new List<string> {
                    "Foot Pursuit Ends in 'Cardio Reassessment'",
                    "A spokesperson said everyone should 'probably start jogging.'",
                },
            },
            ["dead"] = new List<List<string>> {
                new List<string> {
                    "Paid Leave PD Mourns Loss of Life, and of Two Hours of Overtime",
                    "The overtime is expected to be approved anyway.",
                },
                new List<string> {
                    "Call Ends in a Death; Department Offers Thoughts, Prayers and a Template",
                    "The template is attached. Please do not reply-all.",
                },
                new List<string> {
                    "Fatal Incident Under Review; Review Under Review",
                    "The review of the review is expected to be reviewed.",
                },
            },
            ["injured"] = new List<List<string>> {
                new List<string> {
                    "Hospital Bills Department; Department Bills Suspect; Suspect Bills Hospital",
                    "Economists are calling it 'the circle of life.'",
                },
                new List<string> {
                    "Suspect Taken to Hospital; Forms Follow in Triplicate",
                    "The suspect arrived first. The forms are still in the lobby.",
                },
                new List<string> {
                    "Ambulance Arrives Faster Than the Department Reply-All",
                    "EMS praised for 'doing the job the email chain pretended to.'",
                },
                new List<string> {
                    "Injured Suspect Gets Care; Paperwork Gets Admitted Too",
                    "Both are in stable condition, and both are very long.",
                },
            },
            ["taser"] = new List<List<string>> {
                new List<string> {
                    "Taser Works Exactly as Advertised; Advertiser Surprised",
                    "The company has asked to use the footage in a commercial.",
                },
                new List<string> {
                    "Suspect Tased, Reviews Taser 'Shocking'",
                    "Customer service rating: one volt out of five.",
                },
                new List<string> {
                    "Taser Deployed; Officer Rates the Experience 'Very Brief'",
                    "The suspect rated it higher, then lower, then sat down.",
                },
                new List<string> {
                    "Suspect Electrified Into Cooperation",
                    "Management says this is not the preferred method of onboarding.",
                },
            },
            ["civHurt"] = new List<List<string>> {
                new List<string> {
                    "Bystander Hurt; Department Offers Thoughts, Prayers and Validated Parking",
                    "Parking is validated for up to two hours. Prayers have no limit.",
                },
                new List<string> {
                    "Bystander Injured; Officials Promise a 'Robust Pamphlet'",
                    "The pamphlet will be ready by the next incident.",
                },
                new List<string> {
                    "Civilian Hurt in the Chaos; Department Calls It a Learning Opportunity",
                    "The civilian called it something else, in a different font.",
                },
            },
            ["clean"] = new List<List<string>> {
                new List<string> {
                    "Paid Leave PD Shift Ends With Nobody on Paid Leave",
                    "The union called it 'a worrying trend.'",
                },
                new List<string> {
                    "Officer Follows Training Exactly; Trainers Demand to Know Which Training",
                    "An audit is underway. The training was never paid for.",
                },
                new List<string> {
                    "Officer Completes Entire Call Without Incident, Department Investigates",
                    "Investigators are baffled by the lack of an incident.",
                },
                new List<string> {
                    "Calm Voice Defeats Situation; Training Budget Baffled",
                    "The budget says it did not pay for this.",
                },
                new List<string> {
                    "Nobody Hurt, Everybody Confused, Paperwork Thrilled",
                    "The paperwork asked to be framed and mounted.",
                },
                new List<string> {
                    "Officer Uses Words; Words Work; Department Wants to Know How",
                    "A task force has been formed to repeat the experiment.",
                },
                new List<string> {
                    "Peaceful Resolution Reported; Locals Check Calendars",
                    "It is not a holiday. Residents say they are \"cautiously suspicious.\"",
                },
                new List<string> {
                    "Call Cleared With Zero Drama, Zero Rounds, Several Forms",
                    "The forms were not clear about which zero was which.",
                },
            },
            ["cuffedRough"] = new List<List<string>> {
                new List<string> {
                    "Suspect Arrested Eventually; Process Described as 'Scenic'",
                    "Several detours were taken, none of them planned.",
                },
                new List<string> {
                    "Arrest Made After Several Detours and One Lecture",
                    "The lecture was not requested and, per witnesses, not helpful.",
                },
                new List<string> {
                    "Officer Gets There in the End, With Notes",
                    "The notes were sent to a supervisor who wrote back, \"Noted.\"",
                },
            },
            ["cuffed"] = new List<List<string>> {
                new List<string> {
                    "Arrest Goes by the Book; Book Found in Patrol Car, Unopened",
                    "The book has been logged into evidence. It is still unopened.",
                },
                new List<string> {
                    "Suspect Arrested; Everybody Home by Morning, Roughly",
                    "The morning, a spokesperson said, 'was always the plan.'",
                },
                new List<string> {
                    "Standard Arrest Described as 'Standard' by Standard Source",
                    "The source stands by the standard. It is standing.",
                },
                new List<string> {
                    "Suspect Taken In Without Incident, Pending Incident Report",
                    "The report lists the incident as \"a typical Tuesday.\"",
                },
            },
            ["aid"] = new List<List<string>> {
                new List<string> {
                    "Officer Performs CPR Correctly; Department Adds It to Recruiting Poster",
                    "The new poster reads 'Sometimes We Do This.'",
                },
                new List<string> {
                    "Officer Provides Aid; Union Proposes Rebrand of Aid",
                    "The new name is \"Compassion-as-a-Service.\"",
                },
                new List<string> {
                    "Medics Arrive, Applaud Officer, Hold Invoice",
                    "The invoice was also applauded, then forwarded.",
                },
                new List<string> {
                    "Resident Found Safe on Floor, Claims to Live There Now",
                    "Neighbor admits the floor looks comfortable.",
                },
            },
            ["talked"] = new List<List<string>> {
                new List<string> {
                    "Officer Talks Suspect Down; Suspect Talks Officer Onto a Podcast",
                    "Episode one drops Thursday. It is three hours long.",
                },
                new List<string> {
                    "Situation Resolved by Talking; Talking Declared Underfunded",
                    "The council will discuss funding after lunch, which is next quarter.",
                },
                new List<string> {
                    "Officer Leaves Scene Better Than Found, Cites 'Vibes'",
                    "The department says 'vibes' are not a metric and asks for a metric.",
                },
            },
            ["generic"] = new List<List<string>> {
                new List<string> {
                    "Paid Leave PD Responds to Call; Call Holding Steady",
                    "Further updates will follow once someone finds the pen.",
                },
                new List<string> {
                    "Call Cleared; Department Reminds Public It Was a Call",
                    "More details will follow, in a different format, to a different list.",
                },
                new List<string> {
                    "Officer Responds to Incident; Incident Responds Back",
                    "Both parties reached the end of the shift, eventually.",
                },
                new List<string> {
                    "Police Handle Thing; Thing Handled, Mostly",
                    "The department's statement was 'we handled it, ish.'",
                },
                new List<string> {
                    "Another Call Closed; Another Form Opened",
                    "Sources say the form is 'the actual job.'",
                },
            },
        };

        /// <summary>One or two per call type, for a call that ended without anything worse.</summary>
        internal static readonly Table<List<List<string>>> CALL_POOLS = new Table<List<List<string>>> {
            ["traffic-stop"] = new List<List<string>> {
                new List<string> {
                    "Driver Cites 'Vibes' as Reason for 58 in a 35",
                    "The vibes have been issued a written warning.",
                },
                new List<string> {
                    "Man Explains He Was Only Speeding to Get Away From the Speeding",
                    "The logic was described as 'circular, like the wheels.'",
                },
                new List<string> {
                    "Route 9 Stop Ends; Officer Now Knows Driver's Entire Life Story",
                    "The story includes a cousin, a casino and 'a whole thing with a goat.'",
                },
                new List<string> {
                    "Driver Promises He Pays Officer's Salary; Officer Asks for a Raise",
                    "Negotiations broke down over the taillight.",
                },
            },
            ["domestic-3b"] = new List<List<string>> {
                new List<string> {
                    "Neighbor Hears Everything, Reports Everything, Wants Credit",
                    "The neighbor keeps a log. The log has tabs and a dedicated color.",
                },
                new List<string> {
                    "Couple Agrees on One Thing: Officer Should Leave",
                    "Officer reports it was the most agreement of the year.",
                },
                new List<string> {
                    "Third Disturbance This Year; Neighbor Starts New Tab in the Log",
                    "The tab is titled \"Again.\"",
                },
                new List<string> {
                    "Plate Dies in Domestic Dispute; Plate Survived by Pieces",
                    "Funeral arrangements will be made by a broom.",
                },
            },
            ["bar-fight"] = new List<List<string>> {
                new List<string> {
                    "Anchor Bar Brawl Ends; Stool Declared Total Loss",
                    "It was not a good stool, but it was their stool.",
                },
                new List<string> {
                    "Closing Time Fistfight Settled Before Last Call, Barely",
                    "Bartender requests that next time police 'pick one fight and stay.'",
                },
                new List<string> {
                    "Two Men, One Spilled Drink, Zero Winners",
                    "The drink, however, is believed to have been delicious.",
                },
                new List<string> {
                    "Bartender Asks Police to 'Take Them Both,' Offers Receipt",
                    "The receipt included a line for the stool.",
                },
            },
            ["shoplifter"] = new List<List<string>> {
                new List<string> {
                    "Man Detained Over Rotisserie Chicken; Chicken Declines to Comment",
                    "Sources say the chicken was last seen near a lime.",
                },
                new List<string> {
                    "Corner Store Theft Foiled; Lime Recovered Unharmed",
                    "The lime has been returned to its family, the produce section.",
                },
                new List<string> {
                    "'It Fell in the Bag,' Says Man; Bag Declines to Comment",
                    "The bag, reached by phone, 'had a long day too.'",
                },
                new List<string> {
                    "Loss Prevention Prevents Loss of One Sandwich",
                    "The sandwich is expected to make a full recovery, on a shelf.",
                },
            },
            ["welfare-check"] = new List<List<string>> {
                new List<string> {
                    "Elderly Man Found on Floor, Says He 'Was Just Resting'",
                    "Neighbor says the floor is not a resting place. The floor disagrees.",
                },
                new List<string> {
                    "Neighbor's Hunch Pays Off; Neighbor Pleased, Cat Indifferent",
                    "The cat was asked for comment and was asleep.",
                },
                new List<string> {
                    "Welfare Check Finds Welfare, Mostly",
                    "The \"mostly\" is under review and has a cane.",
                },
            },
            ["person-in-crisis"] = new List<List<string>> {
                new List<string> {
                    "Man Found Safe in Park After Sister Calls",
                    "She called at five in the morning. He is with people who can help.",
                },
                new List<string> { "Officer and Man Talk by Pond Until Help Arrives", "Nobody was hurt." },
                new List<string> { "Text Message Leads Police to Man in Park", "A jogger stayed until he was found." },
            },
            ["slumped-driver"] = new List<List<string>> {
                new List<string> {
                    "Driver Found Asleep at Wheel; Wheel Unharmed",
                    "The wheel was unavailable for comment but looked relieved.",
                },
                new List<string> {
                    "'I Was Resting My Eyes,' Says Man Whose Eyes Were Resting Loudly",
                    "The eyes, per sources, were also snoring.",
                },
                new List<string> {
                    "Parked Car Becomes Bedroom, Officer Becomes Alarm Clock",
                    "The alarm clock was rated \"firm but fair.\"",
                },
            },
            ["gas-station-armed"] = new List<List<string>> {
                new List<string> { "Man With Gun Tries to Buy Gum", "He had the five dollars. That part checked out." },
                new List<string> {
                    "Quik Fuel Clerk Still on Phone With 911",
                    "The call ended Thursday. She has not been told.",
                },
                new List<string> {
                    "Hold-Up at Quik Fuel Was 'Kind of a Joke,' Says Only Man Laughing",
                    "The clerk says she did not laugh.",
                },
            },
            ["barricaded-man"] = new List<List<string>> {
                new List<string> {
                    "Man Surrenders to Couch Defense; Couch Honored",
                    "The couch will be awarded a small plaque and no cushion.",
                },
                new List<string> {
                    "Standoff Ends Without Incident; Casserole Delivered Anyway",
                    "The casserole was cold. The family was warm. A statement was issued.",
                },
                new List<string> {
                    "Door Situation Resolved; Door Declines Comment",
                    "The door has asked for time to process, and a lock.",
                },
            },
            ["checkout-time"] = new List<List<string>> {
                new List<string> {
                    "Motel Guest Checks Out Three Days Late; Towels Not Recovered",
                    "The Alibi Inn has introduced a checkout time, printed on a towel.",
                },
                new List<string> {
                    "Bathroom Standoff Ends; Bathroom Reopens to Public",
                    "The tub has asked for privacy.",
                },
            },
            ["room-four"] = new List<List<string>> {
                new List<string> {
                    "Police Find Man in Room 4 Covered in Corn Syrup; Film 'Back on Schedule'",
                    "The tape has been returned to the website it came from.",
                },
                new List<string> {
                    "Welfare Check Interrupts Horror Film; Reviews Mixed",
                    "The officer has asked not to be credited.",
                },
            },
            ["motel-noise"] = new List<List<string>> {
                new List<string> {
                    "One Song, Three Hours, One Officer: Motel Karaoke Ends",
                    "The machine has been returned to the pawn shop, which also declined it.",
                },
                new List<string> {
                    "Alibi Inn Guests Report Silence; Some Miss the Key Change",
                    "Room 3 is humming it. Room 3 cannot stop.",
                },
            },
            ["stuck-at-crossing"] = new List<List<string>> {
                new List<string> {
                    "Driver Naps on Railroad Crossing; Train Takes the Long Way",
                    "The 4:10 freight has filed a complaint, which is just a very long horn.",
                },
                new List<string> {
                    "Sedan Removed From Tracks; Driver Asks if He Missed His Exit",
                    "He had. By about six hours.",
                },
            },
            ["end-of-the-pier"] = new List<List<string>> {
                new List<string> {
                    "Man at End of Pier Talked Back to Land",
                    "The seagulls who gathered for the outcome have been asked to disperse.",
                },
                new List<string> {
                    "Harbor Standoff Ends Quietly; Pier Remains Exactly as Long",
                    "The city has no plans to shorten it.",
                },
            },
            ["grill-incident"] = new List<List<string>> {
                new List<string> {
                    "Trailer Court Grill Dispute Ends; Burgers Declared a Total Loss",
                    "Neighbours describe the patties as \"evidence\" and \"still on fire\".",
                },
                new List<string> {
                    "Officer Confiscates Spatula at Sunset Trailer Court",
                    "It has been booked into property, still greasy.",
                },
            },
            ["bake-sale"] = new List<List<string>> {
                new List<string> {
                    "Church Bake Sale Brawl: Lemon Bars Remain Unaccounted For",
                    "The congregation has forgiven everyone, except whoever took the lemon bars.",
                },
                new List<string> {
                    "First Church of the Deductible Reopens Table; Prices Now Final",
                    "Haggling over brownies is now a sin.",
                },
            },
            ["unit-13"] = new List<List<string>> {
                new List<string> {
                    "Man Buys Storage Unit for $40; Unit Comes With Man",
                    "U-Hide-It has added the words \"no people\" to its auction listings.",
                },
                new List<string> {
                    "Storage Yard Dispute Ends; Lamp Released to Owner",
                    "Unit twelve has asked about its electric bill.",
                },
            },
            ["flamingo-violation"] = new List<List<string>> {
                new List<string> {
                    "HOA Demands Arrest Over 42 Flamingos; Officer Counts Them Twice",
                    "The bylaws have been amended to define a flock.",
                },
                new List<string> {
                    "Park Lane Flamingo Standoff Ends; Roof Flamingo Remains",
                    "Nobody has a ladder long enough.",
                },
            },
            ["test-drive"] = new List<List<string>> {
                new List<string> {
                    "Test Drive Ends After Three Days, One Traffic Stop",
                    "Honest Dale has limited test drives to the block, and to one afternoon.",
                },
                new List<string> {
                    "Driver Stopped With Dealer Balloons Still on Mirror",
                    "The balloons have been returned to Dale. Deflated.",
                },
            },
            ["aftermath-drive-through"] = new List<List<string>> {
                new List<string> {
                    "Driver Who Hit Building Asks for Large Fries",
                    "The building does not have a drive-through. It does now.",
                },
            },
            ["aftermath-flip-flops"] = new List<List<string>> {
                new List<string> {
                    "Suspect Flees Crash on Foot, in Flip-Flops, at Walking Pace",
                    "Officers report the pursuit was \"leisurely.\"",
                },
            },
            ["aftermath-receipt"] = new List<List<string>> {
                new List<string> {
                    "Man Who Drove Into Building Requests Itemized Receipt",
                    "The receipt has been laminated at his request.",
                },
            },
            ["aftermath-gnomes"] = new List<List<string>> {
                new List<string> {
                    "Crashed Car Full of Garden Gnomes; Elm Heights Rejoices",
                    "Forty gnomes are home. Several are not speaking to their owners.",
                },
            },
            ["report-an-officer"] = new List<List<string>> {
                new List<string> {
                    "Man Reports Officer to Officer; Officer Takes Report",
                    "The complaint has been filed in the drawer, which is the department.",
                },
                new List<string> {
                    "Lobby Dispute Ends With Officer Waving Back",
                    "Sources confirm the wave was sincere. Mostly.",
                },
            },
            ["evidence-return"] = new List<List<string>> {
                new List<string> {
                    "Leaf Blower Returned to Police; Slot Remains Undefeated",
                    "The evidence drop has been relabelled ENVELOPES, in larger letters.",
                },
                new List<string> {
                    "Honest Thief Defeated by Mail Slot",
                    "The department thanks him for his 'effort, if not his measurements.'",
                },
            },
            ["noise-complaint"] = new List<List<string>> {
                new List<string> {
                    "Tuesday Rager Ends; DJ Mayhem Retires 'For Now'",
                    "The fog machine has been returned to its rightful owner, a dentist.",
                },
                new List<string> {
                    "Police Turn Down Bass; Neighbor Hears Own Thoughts for First Time in Days",
                    "Her thoughts were mostly about the bass.",
                },
            },
            ["drunk-disorderly"] = new List<List<string>> {
                new List<string> {
                    "Self-Appointed Bar Mayor Removed From Office",
                    "Three marriages he performed are under review. One coat rack is not contesting.",
                },
                new List<string> {
                    "Regular Escorted From The Anchor; Stool Keeps His Shape",
                    "Staff say the stool \"will never be the same\".",
                },
            },
            ["alley-prowler"] = new List<List<string>> {
                new List<string> {
                    "Headlamp Man Explains Car Doors Were \"a Survey\"",
                    "The survey found most doors were locked, and one guitar.",
                },
                new List<string> {
                    "Alley Prowler Stopped; Napkins Returned to Owner",
                    "The owner says the napkins were the least of it.",
                },
            },
            ["pump-dispute"] = new List<List<string>> {
                new List<string> {
                    "Four Dollars and Twelve Cents: A Standoff",
                    "Pump three has not commented. Pump four sided with the customer.",
                },
                new List<string> {
                    "Man Fights Gas Station Over a Penny; Penny Unavailable for Comment",
                    "Experts say the penny is worth about a penny.",
                },
            },
            ["park-streaker"] = new List<List<string>> {
                new List<string> {
                    "Man Found Blessing Ducks; Ducks Decline to Press Charges",
                    "His jeans were recovered from the pond and placed into evidence, wetly.",
                },
                new List<string> { "Park Incident Ends With Pants", "Witnesses describe the pants as \"a relief\"." },
            },
            ["hedge-feud"] = new List<List<string>> {
                new List<string> {
                    "Hedge Halved; Neighbors Still Not Speaking, Now Through Police",
                    "A laminated survey made with a cat laser was entered into the record.",
                },
                new List<string> {
                    "Park Lane Standoff Ends; Property Line Remains \"Vibes-Based\"",
                    "Both parties have agreed to disagree, loudly.",
                },
            },
            ["gamer-welfare"] = new List<List<string>> {
                new List<string> {
                    "Local Man Found Alive, Online",
                    "His mother in Ohio has asked him to call. He has agreed to \"after this match\".",
                },
                new List<string> {
                    "Welfare Check Ends in Vegetable",
                    "Paramedics report it was his first in three days.",
                },
            },
        };

        internal static readonly Table<List<List<string>>> MOD_POOLS = new Table<List<List<string>>> {
            ["rain"] = new List<List<string>> {
                new List<string> {
                    "Rain Washes Away Evidence, Department Calls It \"Natural Discretion\"",
                    "The rain has been offered a job in records management.",
                },
            },
            ["viral"] = new List<List<string>> {
                new List<string> {
                    "Arrest Footage Hits Two Million Views; Officer Asks About Monetization",
                    "Legal says no. The comments say \"ratio.\"",
                },
            },
            ["surplus"] = new List<List<string>> {
                new List<string> {
                    "Department Buys 400 Tasers, One Bullet; Calls It \"A Pivot\"",
                    "Procurement insists the order form had a typo, and also a very good salesman.",
                },
            },
            ["audit"] = new List<List<string>> {
                new List<string> {
                    "Internal Affairs Audits Report, Finds It \"Disturbingly Fine\"",
                    "Investigators have asked for a second report to compare it to.",
                },
            },
            ["fullMoon"] = new List<List<string>> {
                new List<string> {
                    "Full Moon Blamed for Everything, Including This",
                    "The moon denies the allegations and asks for counsel.",
                },
            },
            ["heatwave"] = new List<List<string>> {
                new List<string> {
                    "Heat Wave Blamed; Officers Blame Heat Wave, Heat Wave Blames Officers",
                    "Everyone agrees it was a very warm shift.",
                },
            },
            ["rookie"] = new List<List<string>> {
                new List<string> {
                    "Rookie Partner Narrates Entire Call; Nobody Asked",
                    "The partner has since requested a performance review of the call.",
                },
            },
            ["budget"] = new List<List<string>> {
                new List<string> {
                    "Budget Cuts Leave One Magazine, One Mural",
                    "The mural is 'very inspiring,' per the mural committee.",
                },
            },
            ["taser5"] = new List<List<string>> {
                new List<string> {
                    "Taser Runs at Five Percent; Officer Runs at Four",
                    "The charger is in a drawer, in a different building.",
                },
            },
            ["fog"] = new List<List<string>> {
                new List<string> {
                    "Dispatch Gets Address Mostly Right, Wrong in a Creative Way",
                    "'It was close,' said a map.",
                },
            },
            ["donut"] = new List<List<string>> {
                new List<string> {
                    "Officer Clears Call Fast; Donuts Remain at Risk",
                    "The donuts, unaware, were sitting out.",
                },
            },
            ["manual"] = new List<List<string>> {
                new List<string> {
                    "Officer Declines to Read Manual, Discovers Controls Anyway",
                    "The manual, a spokesperson said, 'felt seen.'",
                },
            },
        };

        /// <summary>Which story the review tells, worst first. Pure function of the review.</summary>
        public static string BucketOf(Review r)
        {
            if (r.officerDown) return "officerDown";
            if (r.civilians.Exists(c => c.outcome == "killed")) return "civKilled";
            if (r.bystander == "shot") return "bystanderShot";
            if (r.bystander == "tased") return "bystanderTased";
            if (r.bystander == "sprayed") return "bystanderSprayed";
            var forced = r.shots > (r.pestShots ?? 0);
            if (r.unjustified > 0) return r.dead ? "badShootDead" : "badShoot";
            if (forced && r.dead) return "goodShootDead";
            if (forced) return "goodShoot";
            if (r.dead) return "dead";
            if (r.fled) return "fled";
            if (r.civilians.Exists(c => c.outcome == "hurt")) return "civHurt";
            if (r.injured) return "injured";
            if (r.tased) return "taser";
            return "clean";
        }

        internal static double Mix(Review r, string key) =>
            Modifiers.HashSeed(
                $"{Js.Str(r.seed ?? 0)}:{(r.callId ?? "")}:{r.outcome}:{r.grade}:{Js.Str(r.score)}:{Js.Str(Math.Floor(r.duration))}:{key}"
            );

        /// <summary>
        /// The headline for a finished call. A clean call splits between a line about the call itself,
        /// a line about the shift's modifiers, and a line about how it went (a clean sweep, a rough
        /// arrest, medical aid, a talk-down); anything worse gets its own story.
        /// </summary>
        public static Headline HeadlineFor(Review r)
        {
            var bucket = BucketOf(r);
            if (r.news != null)
                return new Headline { paper = PAPER, bucket = bucket, headline = r.news[0], sub = r.news[1] };
            List<string> Item(List<List<string>> pool, string key) => pool[(int)(Mix(r, key) % pool.Count)];
            Headline Done(string b, List<string> it) =>
                new Headline { paper = PAPER, bucket = b, headline = it[0], sub = it[1] };
            if (bucket != "clean")
            {
                return Done(bucket, Item(POOLS[bucket], "main"));
            }
            var roll = Mix(r, "kind") % 100;
            var mods = r.mods?.FindAll(m => MOD_POOLS[m] != null) ?? new List<string>();
            if (mods.Count != 0 && roll < 22)
            {
                var m = mods[(int)(Mix(r, "mod") % mods.Count)];
                return Done("mod", Item(MOD_POOLS[m], "modline"));
            }
            var calls = CALL_POOLS[r.callId ?? ""];
            if (calls != null && roll < 62) return Done("call", Item(calls, "callline"));
            // How it went.
            var forced = r.verdict.tone != "none";
            var o = r.outcome.ToLowerInvariant();
            if (o.Contains("medical") || o.Contains("ems") || o.Contains("hospital"))
                return Done("aid", Item(POOLS["aid"], "aid"));
            if (r.cuffed)
            {
                // Spray, fists or a tackle: no story about calm words, however good the grade.
                var how = forced
                    ? "cuffedRough"
                    : r.grade == "S" || r.grade == "A" ? "clean" : r.grade == "B" ? "cuffed" : "cuffedRough";
                return Done(how, Item(POOLS[how], "how"));
            }
            return r.score >= 70
            && !forced
                ? Done("talked", Item(POOLS["talked"], "talk"))
                : Done("generic", Item(POOLS["generic"], "gen"));
        }

        /// <summary>Headlines any call can get, so they may not say whether the person is a man or a woman.</summary>
        public static readonly List<List<string>> SHARED_HEADLINES = new List<List<string>>(POOLS.Values().Flat()) {
            Js.Spread(MOD_POOLS.Values().Flat()),
        };

        /// <summary>Every headline the paper can run (for tests and the curious).</summary>
        public static readonly List<List<string>> ALL_HEADLINES = new List<List<string>>(SHARED_HEADLINES) {
            Js.Spread(CALL_POOLS.Values().Flat()),
        };
    }
}
