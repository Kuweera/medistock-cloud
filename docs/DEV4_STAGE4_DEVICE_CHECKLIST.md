# DEV4 Stage 4: real-device Android checklist (treatment alerts)

**Purpose.** Stage 4 was tested only with a fake notification plugin and an in-memory database. This list is for a person with a real Android phone and the installed MediStock app. Every "Expected" below is what the code is built to do. **None of it has been seen on a real device.** Write what you actually saw in the last column; a mismatch is a finding, not a failure of the tester.

**Wording to look for.** Alerts are "scheduled on this device", never "delivered". Notification text has counts and times only: **no patient name and no medicine name**. Tapping one opens the **Treatment alerts** page (not the exact card).

## Set-up (before the steps)
1. Installed app (not a browser tab), signed in as a **nurse** with `treatment.administer`. A second person or phone (**Device 2**, online, a browser is fine) can record doses and stop orders.
2. A test facility with **default timings** (30 minutes soon, 30 minutes overdue, no escalation). Open Treatment alerts, "Reminder timings" if you are allowed (`settings.manage`).
3. Create these test orders (TEST patients only):
   - **O1** inpatient medicine, one dose planned about **20 minutes from now**.
   - **O2** inpatient medicine, one dose planned about **90 minutes from now**.
   - **O3** facility-administered appointment (an injection visit) in about **60 minutes**.
   - **O4** take-home outpatient medicine, doses today.
   - **O5** inpatient order that you will **stop** in step 13.
   - **O6** a dose you will put **on hold**.
4. Phone: note the make (Tecno, Infinix and Itel need auto-start and battery "No restrictions" for MediStock).

## Steps
| # | Do | Expected | Seen |
|---|---|---|---|
| 1 | Open the app for the first time after install, online | It asks for notification permission once (the explanation screen mentions Tecno/Infinix/Itel battery settings) | |
| 2 | Choose **Don't allow** | Treatment alerts page says notifications are off for MediStock and that nothing is scheduled on this device. The in-app list still works | |
| 3 | Allow notifications in Android settings, reopen the app, wait 1 minute online | The page shows a count of alerts **scheduled on this device** (more than 0). Wording is "scheduled", not "delivered" | |
| 4 | With the app open and online, check the list | **Needs attention** shows only doses that are due or overdue now. O4 (take-home), O5 stopped, O6 on hold, and doses in the future are **not** there | |
| 5 | Leave the app open, wait for O1's due time | One notification "Treatment due" with "1 scheduled item is due around HH:MM". **No patient or medicine name.** It shows once | |
| 6 | Tap the notification | MediStock opens on the Treatment alerts page (not on the order card) | |
| 7 | Swipe MediStock away from recent apps (**app closed**). Wait for O2's due time | The notification still appears at about the planned time | |
| 8 | Switch on **airplane mode** (after step 3 so the schedule exists). Close the app. Wait for the O3 appointment notification ("Appointment soon") | It still appears (it was scheduled on the phone). Then open the app in airplane mode: the list still shows from local data and the page does not say "delivered" | |
| 9 | On **Device 2**, record the O2 dose as given. Wait, with this phone online | Within about a minute the page count drops and O2 leaves Needs attention. No second notification for O2 | |
| 10 | Repeat step 9 but keep this phone in airplane mode until after the planned time | A notification **may still appear** (known limit: this phone does not know yet). Turn the connection back on: the list updates and the item disappears. The list is the truth | |
| 11 | Open and close the app five times | The same level for the same dose is **not** notified again | |
| 12 | Wait until O1 is 30 minutes past its planned time with nothing recorded | A "Treatment overdue" alert appears once (not another "due") | |
| 13 | On Device 2, **stop O5** (discontinue). Wait online | O5 never appears; if it was scheduled, the count drops and nothing fires for it | |
| 14 | On Device 2, put **O6 on hold**, then release it | While held: no reminder. After release: reminders start again for later doses | |
| 15 | Confirm O4 (take-home) all day | **No** alert and no staff task for it | |
| 16 | Tap **Acknowledge** on an alert | It records who and when. It does **not** record a dose and does **not** stop escalation | |
| 17 | (Optional) Set escalation to 60 minutes. Sign in as the **prescriber** of an order left overdue | Prescriber gets "Treatment escalated". A nurse who is not the prescriber sees it in the list only (labelled), no push | |
| 18 | Sign in as someone **without** treatment permissions | No treatment alerts and no scheduled count | |
| 19 | Facility with **no time zone** set | Page shows the one-line notice that Africa/Kampala is used. Times in notifications are in that zone | |
| 20 | Restart the phone, do **not** open the app, wait for a scheduled time | **Not established by the code.** Write down whether the notification appears. If not, report it: opening the app reschedules everything | |
| 21 | (Optional, needs about 100 due doses) | At most 40 treatment notifications plus one "More treatment alerts" summary; other alerts (stock, expiry) keep their share of the 60 | |

## What to send back
For each step: Pass, Fail or Different, the phone make and Android version, and a screenshot of the notification and of the Treatment alerts page. Anything that fired for a stopped, held or take-home order, any duplicate, and any text containing a name are **serious findings**.
