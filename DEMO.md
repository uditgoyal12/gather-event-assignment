# Four-minute assignment walkthrough

Before recording, start the dedicated MongoDB instance and run `npm run dev`. Open `http://localhost:3001` and an incognito window for the participant. Create a fresh organizer account in the recording. Use fictional contact details and hide the password field when recording.

| Time | Show | Narration |
| --- | --- | --- |
| 0:00–0:30 | Create an organizer account, then open the dashboard. | “Gather gives each organization a private workspace. This account starts with zero events and zero registrations.” |
| 0:30–1:00 | Create **Design Systems Meetup**. Choose **In person**, set a venue, and fill the organizer details. | “The editor collects basic details first. All displayed times are in IST.” |
| 1:00–1:50 | Set the headline, choose a template and accent color, add Schedule and FAQ sections, move one section, then open Preview. | “The organizer can change the layout and section order through the editor. The preview uses the component visitors see.” |
| 1:50–2:20 | Add a required dropdown called **Experience level** with **Beginner** and **Intermediate**. | “Custom questions render automatically, and the server checks choices and required answers.” |
| 2:20–2:55 | Set a general capacity of 12, add a student category with 6, set a total event limit of 15, and keep registration open now. Save and publish. | “A booking must fit the category capacity and the overall event limit. Publishing creates a shareable public link.” |
| 2:55–3:35 | Open the public link in the second window. Register using `visitor@example.test`, answer the dropdown, choose a ticket, and show the receipt. | “The registration ID is generated after the booking succeeds. With local email settings, the confirmation is saved in the outbox.” |
| 3:35–4:10 | Return to the organizer dashboard, refresh, open the participant details, and export CSV. | “The dashboard shows the updated inventory and answers. The exported rows use the same filters as the participant table.” |

For the technical interview, open `server/events.js` and explain how the document revision prevents overselling when two requests arrive together. Then trace the event ID and organization ID through `ownerFilter`, and show how `shared/rules.js` validates dynamic answers.
