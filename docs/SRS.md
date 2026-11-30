# Familiar Play — Software Requirements

**Decision.** Build an optional, voice-first game for a person living with dementia who
enjoys a familiar activity. The caregiver supplies personally meaningful content and can
join the game. The product question is whether the person enjoys a round and whether the
caregiver would set up another. Cognitive improvement is an untested clinical outcome.

## The first experience

Someone who enjoys gardening chooses a "Water the balcony plant" round. A card
identifies a recorded message from Meera. Her clip says "Would you like to play our
plant game?" The person chooses Play or Later. A picture shows a pot and two familiar
objects. "Which would you use to water the plant?" They can say "the little watering
can," touch its picture, ask for a hint, or stop. A hint highlights the can and plays
Meera's recorded cue if available. The round ends with a choice to finish or play
again. It records participation in the game only. A second caregiver-authored activity
uses the same mechanic.

## Users and goals

- Player chooses the activity, language, input and level of help. Design the demo for
  someone able to express a choice by speech or touch, with a caregiver available.
  Experience will vary by person and by day.
- Caregiver chooses one enjoyable low-risk topic together with the player, previews
  wording, records a message and schedules an optional invitation. A family voice is a
  preference to check with the player.
- Judge can observe a full cycle from setup through invitation, play, adaptation,
  reload and deletion on the demo device.

## Functional requirements and acceptance

| ID | Behavior | Acceptance example |
|---|---|---|
| F01 | Caregiver selects a locale and creates or edits a named routine with one to three rounds. Each round contains a picture or text cue, two distinct choices, a target, accepted phrases and one specific hint. Preview before saving. | Changing the second choice in preview changes it in the next session. Invalid targets or duplicate choices block save with the field identified. |
| F02 | A family voice profile consists of speaker label, language and actual recordings bound to invitation or hint IDs. Obtain the speaker's permission to store and play clips on this device. Player opts into hearing them. Provide record, stop, preview, replace, delete and captions. | Deleting a profile clears its audio and links, including scheduled playback. Updating the wording detaches a stale clip until rerecorded. A missing clip uses visible wording and an available device voice identified as such. |
| F03 | Home offers Play and Later. Play launches one short activity with one prompt at a time. Choose, hint, repeat, show me, skip, pause or finish by voice or touch. | Skip advances once. Finish cancels audio and listening immediately via the visible control. Restart always requires an explicit choice. |
| F04 | Each round starts with two choices. A clear non-target answer or request for help offers a cue. After a second clear non-target answer, show the target and offer Continue or Finish. Repeat leaves the round intact. | Unknown speech, silence, echo, and mic errors leave choices and assistance unchanged. The player can bypass the challenge with Show me at any point. |
| F05 | If the person uses help in two successive rounds, offer "Start with a hint?" for the next round. Accept or decline. Reset at the next session. Caregiver can choose hints from the start. | A person who declines sees the ordinary prompt. A person who accepts can still skip. No automatic increase in difficulty, diagnosis, forced repetition, timer pressure or public ranking. |
| F06 | After an initial user gesture unlocks media, manage one audio turn at a time. Label listening, speaking, paused and unavailable. Buffer pauses within an answer. Offer Finish speaking. Match localized accepted choice phrases and commands only against the current prompt. | Five physical-device turns include an ordinary pause, a supported paraphrase, repeat, an unclear response and stop. Ambiguous answers request clarification. An old recognition callback cannot change a newer round. |
| F07 | Caregiver sets one daily local-time invitation and previews it with Play now. When enabled and the app is open and audio unlocked, a due invitation may play its approved clip once. Provide Play, Later (ten minutes) and Dismiss today. | Reload in the same minute does not replay. Editing or disabling the schedule cancels pending playback. Defer during a game. Opening after a missed time offers today's invitation silently. Closed-app alarms are outside the demo. |
| F08 | Caregiver summary shows date, routine, rounds attempted, hints requested and whether the player finished or chose to stop. | Recognition errors do not count as attempts. Reload retains a completed summary exactly once. No interpretation of health or ability. |
| F09 | Cache app and seed content after first online load. Store clips and settings locally. Offline play supports touch, captions and stored audio. Provide a caregiver control to clear all personal content after confirmation. | On a previously loaded device in airplane mode, reopen, play one round with its clip, finish, and delete the profile. Reload confirms deletion. |
| F10 | Ship English and one NER language validated by a fluent reviewer; Assamese is the proposed first choice. Each locale provides labels, prompts, cues, command aliases and captions. | Reviewer plays the round on the target device. Disclose actual support separately for text, recorded playback and live recognition. An unreviewed pack stays out of the demo selector. |
| F11 | One primary action per screen, plain respectful language, captions beside audio, keyboard operation, visible focus, 48 CSS pixel minimum player targets, large readable text and 200% zoom. | At 360 CSS pixels wide, the player can reach every action without horizontal scrolling. Focus moves to the new prompt after navigation and stays stable during a repeat. |
| F12 | Ask separately before sending any participant speech to an optional external transcription service. Capture only while session listening is enabled. Discard participant audio after recognition. Keep API secrets on a server. | Default local demo works with zero provider credits. Denying mic or external speech still permits the entire game. Session summaries omit recordings and transcripts. |

## Product validation and release decision

Ask one consenting caregiver to create a personally relevant round, schedule it and
change the recording without coaching. Observe setup time, hesitation and whether they
would use it again. If feasible and welcome, invite the person to choose between
playing and another activity, with the caregiver present. Stop when they wish. Record
anonymous usability observations only. A team member acting out the demo verifies
mechanics and cannot establish preference or benefit. Defer household deployment
pending accessibility, privacy and caregiver review.

## Relationship to the presentation

| Presentation feature | Delivery decision |
|---|---|
| Cognitive games and personalization | P0 two-choice object recognition anchored in a pleasant routine. More prompts are data. P1 adds a second mechanic, ordering two steps, after testing the first. |
| Memory assistance, multilingual speech and offline operation | P0 family-recorded invitations and hints, foreground schedule and offline touch/playback. Validate regional language on-device. |
| Caregiver dashboard and trends | P0 descriptive local session summary. P1 caregiver-selected favorites and optional export after consent review. |
| NFC cues and wider game library | P2 test whether tapping a physical object to launch a saved activity helps a household. Expand content only after observing repeat use. |
| SOS, GPS and cloud sync | Separate future work requiring permissions, reliability and access-control design. Never imply the prototype monitors emergencies or delivers medication reminders. |

## Evidence and limits

NICE recommends offering activities tailored to the person's preferences. Its
recommendations about structured therapy do not validate this standalone game. Use
willingness to participate, ease of stopping and caregiver setup as early product
measures. [NICE recommendations 1.4.1–1.4.7](https://www.nice.org.uk/guidance/ng97/chapter/Recommendations)

Give the person time to respond, use short prompts and leave room for nonverbal
answers. These choices also make uncertain speech recognition recoverable.
[Alzheimer's Society communication guidance](https://www.alzheimers.org.uk/about-dementia/stages-and-symptoms/dementia-symptoms/how-to-communicate-dementia)
