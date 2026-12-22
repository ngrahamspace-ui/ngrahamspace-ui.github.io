document.addEventListener("DOMContentLoaded", () => {
    const deadlineLabel = "28 February 2027";
    const deadlineAt = Date.parse("2027-03-01T00:00:00Z");
    const closedMessage = `RSVPs and amendments closed at the end of ${deadlineLabel} (UK time). Please contact Nick or Belinda directly about any changes.`;
    const amendmentHelp = `Use your private amendment link to update your attendance, meal choices and other details by ${deadlineLabel} (UK time). RSVPs and amendment links close at the end of that day. After the deadline, please contact Nick or Belinda directly about any changes. If you can no longer attend, please let us know as soon as possible.`;
    const deadline = document.querySelector('.rsvp-deadline');
    if (deadline) deadline.innerHTML = `Please respond by <strong><time datetime="2027-02-28">${deadlineLabel}</time></strong>. Amendment links also close at the end of this day (UK time).`;
    const deadlineFaq = [...document.querySelectorAll('details')].find(item => item.querySelector('summary')?.textContent === 'When should I RSVP by?');
    if (deadlineFaq) deadlineFaq.querySelector('strong').textContent = deadlineLabel;
    let amendmentFaq = [...document.querySelectorAll('details')].find(item => item.querySelector('summary')?.textContent === 'Can I change my RSVP or meal choices after submitting them?');
    if (!amendmentFaq && deadlineFaq) { amendmentFaq = document.createElement('details'); amendmentFaq.innerHTML = '<summary>Can I change my RSVP or meal choices after submitting them?</summary><p></p>'; deadlineFaq.after(amendmentFaq); }
    if (amendmentFaq) amendmentFaq.querySelector('p').textContent = amendmentHelp;
    // Upgrade the menu in previously generated invitation pages after normal unlock.
    const mainUpdates = [
        ["10-hour slow-braised shin of beef", "Slow cooked blade of beef", "Creamed potatoes, savoy cabbage, mushrooms and braising jus"],
        ["Sea bass fillet", "Pan roasted salmon fillet", "Crushed new potatoes, fine green beans, lemon and chive cream sauce"],
        ["Chargrilled cauliflower steak", "Smoked tofu Katsu curry", "Steamed sticky rice, sesame and Asian greens"],
        ["Falafel and polenta burger", "Smoked tofu Katsu curry", "Steamed sticky rice, sesame and Asian greens"]
    ];
    document.getElementById("guestMealTemplate")?.content.querySelectorAll('[data-guest-field="main"] option').forEach(option => {
        const update = mainUpdates.find(([previous, current]) => option.value === previous || option.value === current);
        if (update) { option.value = update[1]; option.textContent = `${update[1]}, ${update[2][0].toLowerCase()}${update[2].slice(1)}`; option.dataset.description = update[2]; }
    });
    const dessertMenu = '<strong>Trio of desserts</strong><ul><li>Eton mess.</li><li>Warm chocolate brownie, golden syrup marshmallow, salted caramel sauce and orange salad.</li><li>Madagascan vanilla cheesecake, fresh summer berry compote.</li></ul><p>No selection needed.</p>';
    const childMenu = {
        starter: ['Melon boat (V)', 'Dough balls with garlic butter (V)'],
        main: ['Chicken goujons with chips and salad', 'Cheese & tomato pizza and chips (V)']
    };
    const dessertNote = document.getElementById("guestMealTemplate")?.content.querySelector('.dessert-note');
    if (dessertNote) {
        const dessert = document.createElement('div');
        dessert.className = 'dessert-note';
        dessert.innerHTML = dessertMenu;
        dessertNote.replaceWith(dessert);
    }
    const config = window.WEDDING_CONFIG || {};
    const localBackend = config.previewApi && ["localhost", "127.0.0.1"].includes(location.hostname);
    const live = !!(config.managedApi || localBackend || (config.supabaseUrl && config.publishableKey));
    const api = live ? import("./wedding-client.mjs").then(module => module.createClient(config)) : null;
    // Sample invitations only. Replace this trial with private server-side lookup
    // before adding real guests; never publish a real guest list in browser code.
    const invitations = [
        { title: "Example couple", guests: ["Alex Example", "Jamie Example"] },
        { title: "Example family", guests: ["Taylor Example", "Casey Example", "Rowan Example", "Ellis Example"] },
        { title: "Morgan Sample", guests: ["Morgan Sample"] }
    ];
    const normalizeName = name => name.trim().replace(/\s+/g, " ").toLocaleLowerCase("en-GB");
    const form = document.getElementById("rsvpForm");
    const lookup = document.getElementById("lookupStage");
    const party = document.getElementById("partyStage");
    const review = document.getElementById("reviewStage");
    const complete = document.getElementById("completeStage");
    const status = document.getElementById("formStatus");
    const stopIfClosed = () => {
        if (Date.now() < deadlineAt) return false;
        status.textContent = closedMessage;
        ['findInvitation', 'confirmGuestName', 'reviewResponse', 'finishTrial'].forEach(id => { const button = document.getElementById(id); if (button) button.disabled = true; });
        return true;
    };
    const guests = document.getElementById("partyGuests");
    const extras = document.getElementById("householdExtras");
    const email = document.getElementById("householdEmail");
    const song = document.getElementById("songRequest");
    let invitation;
    let currentStep = 0;
    let cards = [];

    const element = (tag, className, text) => {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text !== undefined) node.textContent = text;
        return node;
    };
    const nameInput = document.getElementById("invitationName");
    const nameConfirmation = element("section", "rsvp-name-confirmation");
    nameConfirmation.id = "nameConfirmation";
    nameConfirmation.hidden = true;
    nameConfirmation.setAttribute("aria-labelledby", "nameConfirmationTitle");
    nameConfirmation.innerHTML = `<h4 id="nameConfirmationTitle" tabindex="-1">Is this you?</h4><p id="matchedGuestName"></p><p>Confirm your name to open your invitation.</p><div class="rsvp-action-row"><button type="button" class="button button--dark" id="confirmGuestName">Yes, that's me</button><button type="button" class="text-link" id="rejectGuestName">No, search again</button></div>`;
    document.getElementById("findInvitation").after(nameConfirmation);
    let pendingMatch = null, lookupVersion = 0;
    const clearNameConfirmation = () => { pendingMatch = null; nameConfirmation.hidden = true; };
    const reportIssue = element("div", "rsvp-issue-help");
    reportIssue.hidden = true;
    const reportButton = element("button", "text-link", "Report a name issue");
    reportButton.type = "button";
    reportButton.setAttribute("aria-haspopup", "dialog");
    reportButton.setAttribute("aria-controls", "rsvpIssueDialog");
    reportIssue.append(reportButton);
    status.after(reportIssue);
    let lookupError = "";
    const announce = message => {
        status.textContent = message;
        reportIssue.hidden = true;
    };
    const lookupFailed = message => {
        announce(message);
        lookupError = message;
        reportIssue.hidden = false;
    };

    // Build this alongside the RSVP so the password-protected landing page can
    // use the same reporting flow without rebuilding its encrypted markup.
    const reportDialog = element("dialog", "rsvp-issue-dialog");
    reportDialog.id = "rsvpIssueDialog";
    reportDialog.setAttribute("aria-labelledby", "rsvpIssueTitle");
    reportDialog.setAttribute("aria-describedby", "rsvpIssueIntro");
    reportDialog.innerHTML = `
        <button class="dialog-close" type="button" id="closeRsvpIssue" aria-label="Close issue report">&times;</button>
        <p class="eyebrow">We're here to help</p>
        <h2 id="rsvpIssueTitle" tabindex="-1">Report an RSVP issue</h2>
        <p id="rsvpIssueIntro">Tell us what happened so Nick and Belinda can help with your invitation.</p>
        <form id="rsvpIssueForm" novalidate>
            <div class="form-field"><label for="rsvpIssueName">Full name</label><input id="rsvpIssueName" type="text" autocomplete="name" required maxlength="120"></div>
            <div class="form-field"><label for="rsvpIssueReason">What's the issue?</label><select id="rsvpIssueReason"><option>Full name not working</option><option>Invitation details are incorrect</option><option>Another RSVP issue</option></select></div>
            <div class="form-field"><label for="rsvpIssueDetails">Additional details <span id="rsvpIssueDetailsHint">Optional</span></label><textarea id="rsvpIssueDetails" rows="3" maxlength="1000" aria-describedby="rsvpIssueDetailsHint" placeholder="For example, another name you use or what you were trying to do."></textarea></div>
            <p class="form-help">Next, you'll review an email to n.graham.space+error@gmail.com. You'll send it from your own email app.</p>
            <div class="rsvp-action-row"><button class="text-link" type="button" id="cancelRsvpIssue">Cancel</button><button class="button button--dark" type="submit">Review email</button></div>
        </form>
        <section id="rsvpIssueReview" hidden aria-labelledby="rsvpIssueReviewTitle">
            <h3 id="rsvpIssueReviewTitle" tabindex="-1">Ready to email us?</h3>
            <p class="form-help">Check the details below, then open the draft and press Send in your email app.</p>
            <pre class="rsvp-issue-preview" id="rsvpIssuePreview"></pre>
            <div class="rsvp-action-row"><button class="text-link" type="button" id="editRsvpIssue">Edit details</button><a class="button button--dark" id="openRsvpIssueEmail" href="mailto:n.graham.space+error@gmail.com">Open email draft</a></div>
            <p class="form-help">No email app? <button class="text-link" type="button" id="copyRsvpIssue">Copy email details</button> and paste them into your email service.</p>
            <p class="form-status" id="rsvpIssueStatus" role="status" aria-live="polite"></p>
        </section>`;
    document.body.append(reportDialog);
    const reportForm = document.getElementById("rsvpIssueForm");
    const reportName = document.getElementById("rsvpIssueName");
    const reportReason = document.getElementById("rsvpIssueReason");
    const reportDetails = document.getElementById("rsvpIssueDetails");
    const reportReview = document.getElementById("rsvpIssueReview");
    const reportPreview = document.getElementById("rsvpIssuePreview");
    const reportStatus = document.getElementById("rsvpIssueStatus");
    const reportEmail = document.getElementById("openRsvpIssueEmail");
    reportButton.addEventListener("click", () => {
        reportForm.reset();
        reportName.setCustomValidity("");
        reportDetails.setCustomValidity("");
        reportDetails.required = false;
        document.getElementById("rsvpIssueDetailsHint").textContent = "Optional";
        reportName.value = document.getElementById("invitationName").value.trim();
        reportForm.hidden = false;
        reportReview.hidden = true;
        reportStatus.textContent = "";
        reportDialog.showModal();
        document.body.classList.add("dialog-open");
        reportName.focus();
    });
    ["closeRsvpIssue", "cancelRsvpIssue"].forEach(id => {
        document.getElementById(id).addEventListener("click", () => reportDialog.close());
    });
    reportDialog.addEventListener("click", event => {
        if (event.target === reportDialog) {
            const bounds = reportDialog.getBoundingClientRect();
            if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) reportDialog.close();
        }
    });
    reportDialog.addEventListener("close", () => {
        document.body.classList.remove("dialog-open");
        if (!reportIssue.hidden) reportButton.focus();
    });
    [reportName, reportDetails].forEach(input => input.addEventListener("input", () => input.setCustomValidity("")));
    reportReason.addEventListener("change", () => {
        reportDetails.required = reportReason.value !== "Full name not working";
        reportDetails.setCustomValidity("");
        document.getElementById("rsvpIssueDetailsHint").textContent = reportDetails.required ? "Required" : "Optional";
    });
    reportForm.addEventListener("submit", event => {
        event.preventDefault();
        reportName.setCustomValidity(reportName.value.trim() ? "" : "Please enter your full name.");
        reportDetails.setCustomValidity(reportDetails.required && !reportDetails.value.trim() ? "Please tell us a little more about the issue." : "");
        if (!reportForm.reportValidity()) return;
        const recipient = "n.graham.space+error@gmail.com";
        const subject = `RSVP issue: ${reportReason.value}`;
        const body = [
            "Hi Nick and Belinda,", "", "I need some help with my RSVP.", "",
            `Full name: ${reportName.value.trim()}`,
            `Name entered on the website: ${document.getElementById("invitationName").value.trim()}`,
            `Issue: ${reportReason.value}`,
            `Additional details: ${reportDetails.value.trim() || "None provided"}`, "",
            `Website message: ${lookupError}`,
            `Page: ${location.origin}${location.pathname}`, "", "Thank you!"
        ].join("\r\n");
        reportPreview.textContent = `To: ${recipient}\nSubject: ${subject}\n\n${body}`;
        reportEmail.href = `mailto:${recipient}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
        reportStatus.textContent = "";
        reportForm.hidden = true;
        reportReview.hidden = false;
        document.getElementById("rsvpIssueReviewTitle").focus();
    });
    document.getElementById("editRsvpIssue").addEventListener("click", () => {
        reportReview.hidden = true;
        reportForm.hidden = false;
        reportName.focus();
    });
    reportEmail.addEventListener("click", () => {
        reportStatus.textContent = "Your email app should open with a draft. Please press Send there. If it doesn't open, copy the email details instead.";
    });
    document.getElementById("copyRsvpIssue").addEventListener("click", async () => {
        try {
            await navigator.clipboard.writeText(reportPreview.textContent);
            reportStatus.textContent = "Email details copied. Paste them into your email service and send when ready.";
        } catch {
            reportStatus.textContent = "Copy isn't available here. Select and copy the email details shown above, then paste them into your email service.";
        }
    });
    const showStep = (step, focus = true) => {
        clearNameConfirmation();
        currentStep = step;
        [lookup, party, review, complete].forEach((section, index) => {
            section.hidden = index !== step;
            if (section instanceof HTMLFieldSetElement) section.disabled = index !== step;
        });
        document.querySelectorAll(".rsvp-steps li").forEach((item, index) => {
            if (index === Math.min(step, 2)) item.setAttribute("aria-current", "step");
            else item.removeAttribute("aria-current");
        });
        announce("");
        if (focus) [lookup, party, review, complete][step].querySelector("h3").focus();
    };
    const selectedAttendance = card => card.querySelector('input[type="radio"]:checked')?.value;
    const updateCard = (card, changedControl) => {
        const attendance = selectedAttendance(card);
        const accepting = attendance === "Joyfully accept";
        const meals = card.querySelector(".household-guest-meals");
        meals.hidden = !accepting;
        meals.disabled = !accepting;
        const starter = card.querySelector('[data-guest-field="starter"]');
        const main = card.querySelector('[data-guest-field="main"]');
        const evening = live && invitation.guestRecords?.[cards.indexOf(card)]?.event === "evening";
        const child = invitation.guestRecords?.[cards.indexOf(card)]?.age === "child";
        card.querySelectorAll(".meal-select-field, .menu-field, .dessert-note").forEach(item => { item.hidden = !!evening; });
        card.querySelector('.menu-field').hidden = !!evening || child;
        card.querySelectorAll('[data-guest-field="wine"]').forEach(input => { input.disabled = !!evening || child; if (child) input.checked = false; });
        [starter, main].forEach(select => {
            select.required = accepting && !evening;
            select.disabled = !!evening;
            const description = card.querySelector(`[data-description="${select.dataset.guestField}"]`);
            const selected = select.selectedOptions[0];
            description.textContent = selected?.dataset.description
                ? (select.dataset.guestField === "main" ? selected.textContent : selected.dataset.description)
                : `Choose a ${select.dataset.guestField === "starter" ? "starter" : "main"} to see the dish details.`;
        });
        card.querySelector(".guest-response-status").textContent = accepting && evening ? "Attending in the evening" : accepting
            ? (starter.value && main.value ? "Attending · Menu selected" : "Attending · Choose a menu")
            : attendance ? "Declining" : "Choose attendance";
        if (changedControl?.type === "radio" && accepting) card.open = true;
        const anyAttending = cards.some(item => selectedAttendance(item) === "Joyfully accept");
        extras.hidden = !anyAttending;
        extras.disabled = !anyAttending;
    };
    const renderGuests = () => {
        const solo = invitation.guests.length === 1;
        document.getElementById("partyTitle").textContent = solo ? "Your RSVP" : invitation.title;
        party.querySelector("legend").textContent = solo ? "Your attendance and preferences" : "Your party and preferences";
        party.querySelector(".form-help").textContent = solo ? "Please let us know if you can join us, and choose your meal if you accept." : "Choose who can join us. Meal and dietary questions appear only for guests who accept.";
        party.querySelector(".party-bulk-actions").hidden = solo;
        email.closest(".form-field").querySelector(".form-help").textContent = solo ? "Your email address for your RSVP." : "Just one email address for your invitation.";
        document.querySelectorAll(".rsvp-steps li")[1].textContent = solo ? "Your RSVP" : "Your party";
        if (live) review.querySelector(".form-help").textContent = solo ? "Please check your details before sending your RSVP." : "Please check the details for everyone before sending your RSVP.";
        guests.replaceChildren();
        cards = invitation.guests.map((name, index) => {
            const card = element("details", "household-guest");
            card.open = index === 0;
            const summary = element("summary");
            const heading = element("span");
            heading.append(element("strong", "", name), element("small", "guest-response-status", "Choose attendance"));
            summary.append(heading);
            card.append(summary);
            const body = element("div", "household-guest-body");
            const attendance = element("fieldset", "attendance-field");
            attendance.append(element("legend", "", solo ? "Will you join us?" : `Will ${name} attend?`));
            const options = element("div", "attendance-options");
            ["Joyfully accept", "Regretfully decline"].forEach(value => {
                const label = element("label");
                const radio = element("input");
                radio.type = "radio";
                radio.name = `Guest ${index + 1} attendance`;
                radio.value = value;
                radio.required = true;
                const text = element("span");
                text.append(element("strong", "", value));
                label.append(radio, text);
                options.append(label);
            });
            attendance.append(options);
            const meals = element("fieldset", "household-guest-meals");
            meals.disabled = true;
            meals.hidden = true;
            meals.append(element("legend", "visually-hidden", `${name}’s meal and dietary choices`));
            meals.append(document.getElementById("guestMealTemplate").content.cloneNode(true));
            const child = invitation.guestRecords?.[index]?.age === 'child';
            if (child) {
                heading.append(element('small', 'guest-menu-type', "Children’s menu"));
                for (const [kind, dishes] of Object.entries(childMenu)) {
                    const select = meals.querySelector(`[data-guest-field="${kind}"]`);
                    const placeholder = element('option', '', `Choose your ${kind}`);
                    placeholder.value = '';
                    select.replaceChildren(placeholder, ...dishes.map(dish => {
                        const option = element('option', '', dish);
                        option.value = dish;
                        option.dataset.description = dish;
                        return option;
                    }));
                }
                meals.querySelector('.dessert-note').replaceChildren(element('strong', '', 'Dessert'), element('p', '', 'Ice cream. No selection needed.'));
            }
            meals.querySelectorAll("[data-guest-field]").forEach((control, controlIndex) => {
                const kind = control.dataset.guestField;
                control.id = `guest-${index}-${kind}-${controlIndex}`;
                control.name = `Guest ${index + 1} ${kind}`;
                const label = meals.querySelector(`[data-label="${kind}"]`);
                if (label) label.htmlFor = control.id;
                const description = meals.querySelector(`[data-description="${kind}"]`);
                if (description) {
                    description.id = `${control.id}-description`;
                    control.setAttribute("aria-describedby", description.id);
                }
            });
            body.append(attendance, meals);
            card.append(body);
            card.addEventListener("change", event => updateCard(card, event.target));
            guests.append(card);
            const saved = invitation.guestRecords?.[index];
            if (saved?.attendance && saved.attendance !== "pending") {
                const value = saved.attendance === "accepted" ? "Joyfully accept" : "Regretfully decline";
                [...card.querySelectorAll('input[type="radio"]')].find(input => input.value === value).checked = true;
                card.querySelector('[data-guest-field="starter"]').value = saved.starter || "";
                card.querySelector('[data-guest-field="main"]').value = saved.main || "";
                card.querySelector('[data-guest-field="diet"]').value = saved.needs || "";
                card.querySelectorAll('[data-guest-field="wine"]').forEach(input => { input.checked = saved.wine?.includes(input.value) || false; });
            }
            return card;
        });
        cards.forEach(card => updateCard(card));
    };
    const openInvitation = result => {
        invitation = live ? { title: result.title, guests: result.guests.map(g => g.name), guestRecords: result.guests, token: result.token } : result;
        email.value = ""; song.value = "";
        renderGuests(); showStep(1);
    };
    const confirmMatch = (result, version) => {
        pendingMatch = { result, version };
        document.getElementById("matchedGuestName").textContent = result.matchedName;
        document.getElementById("confirmGuestName").disabled = false;
        nameConfirmation.hidden = false;
        announce("");
        document.getElementById("nameConfirmationTitle").focus();
    };
    const findInvitation = async () => {
        if (stopIfClosed()) return;
        if (!form.reportValidity()) return;
        clearNameConfirmation();
        const version = ++lookupVersion;
        const name = normalizeName(nameInput.value);
        if (live) {
            const button = document.getElementById("findInvitation");
            button.disabled = true; announce("Finding your invitation…");
            try {
                const result = await (await api).request("guest-lookup", { name });
                if (version !== lookupVersion) return;
                if (result.confirmationRequired) confirmMatch(result, version);
                else openInvitation(result);
            } catch (error) { if (version === lookupVersion) lookupFailed(error.message); }
            finally { button.disabled = false; }
            return;
        }
        const matches = invitations.filter(item => item.guests.some(guest => normalizeName(guest) === name));
        if (!matches.length && name) {
            const words = name.split(" ");
            const candidates = invitations.flatMap(item => item.guests.map(guest => ({ invitation:item, name:guest }))).filter(guest => {
                const parts = normalizeName(guest.name).split(" ");
                return parts[0] === words[0] || parts.at(-1) === words.at(-1);
            });
            if (candidates.length === 1) { confirmMatch({ matchedName:candidates[0].name, invitation:candidates[0].invitation }, version); return; }
        }
        if (matches.length !== 1) {
            lookupFailed(matches.length > 1
                ? "We found more than one invitation for that name. Please get in touch so we can help."
                : "We couldn’t match that sample invitation. Try Alex Example or Taylor Example.");
            return;
        }
        openInvitation(matches[0]);
    };
    nameInput.addEventListener("input", () => { lookupVersion++; clearNameConfirmation(); announce(""); });
    document.getElementById("rejectGuestName").addEventListener("click", () => { lookupVersion++; clearNameConfirmation(); announce("Try your full name, or contact Nick or Belinda if you need help."); nameInput.focus(); });
    document.getElementById("confirmGuestName").addEventListener("click", async () => {
        if (stopIfClosed()) return;
        const pending = pendingMatch;
        if (!pending) return;
        const button = document.getElementById("confirmGuestName"), findButton = document.getElementById("findInvitation");
        button.disabled = true; findButton.disabled = true;
        try {
            const result = live ? await (await api).request("guest-confirm", { token:pending.result.confirmationToken }) : pending.result.invitation;
            if (pending.version === lookupVersion) openInvitation(result);
        } catch (error) { if (pending.version === lookupVersion) { clearNameConfirmation(); lookupFailed(error.message); } }
        finally { button.disabled = false; findButton.disabled = false; }
    });
    const responses = () => cards.map((card, index) => {
        const attendance = selectedAttendance(card);
        const accepting = attendance === "Joyfully accept";
        const dining = accepting && (!live || invitation.guestRecords[index].event === "day");
        return {
            name: invitation.guests[index], attendance,
            id: invitation.guestRecords?.[index]?.id,
            evening: live && invitation.guestRecords[index].event === "evening",
            child: invitation.guestRecords?.[index]?.age === "child",
            starter: dining ? card.querySelector('[data-guest-field="starter"]').value : "",
            main: dining ? card.querySelector('[data-guest-field="main"]').value : "",
            wine: dining && invitation.guestRecords?.[index]?.age !== "child" ? [...card.querySelectorAll('[data-guest-field="wine"]:checked')].map(control => control.value) : [],
            diet: accepting ? card.querySelector('[data-guest-field="diet"]').value.trim() : ""
        };
    });
    const reviewResponse = () => {
        if (stopIfClosed()) return;
        if (!form.reportValidity()) return;
        const list = responses();
        const target = document.getElementById("householdReview");
        target.replaceChildren();
        const attending = list.filter(guest => guest.attendance === "Joyfully accept").length;
        target.append(element("p", "household-totals", `${attending} attending · ${list.length - attending} declining`));
        list.forEach(guest => {
            const item = element("article", "guest-review");
            item.append(element("h4", "", guest.name), element("p", "", guest.attendance));
            if (guest.attendance === "Joyfully accept") {
                if (guest.evening) item.append(element("p", "", "Evening invitation"));
                else {
                    item.append(element("p", "", `Starter: ${guest.starter}`), element("p", "", `Main: ${guest.main}`));
                    if (guest.child) item.append(element('p', '', 'Dessert: Ice cream'));
                    else item.append(element("p", "", `Wine: ${guest.wine.join(", ") || "None selected"}`));
                }
                if (guest.diet) item.append(element("p", "", `Guest needs: ${guest.diet}`));
            }
            target.append(item);
        });
        target.append(element("p", "", `Contact email: ${email.value.trim()}`));
        if (attending && song.value.trim()) target.append(element("p", "", `Song suggestion: ${song.value.trim()}`));
        showStep(2);
    };

    form.addEventListener("invalid", event => {
        const card = event.target.closest(".household-guest");
        if (card) card.open = true;
    }, true);
    document.getElementById("findInvitation").addEventListener("click", findInvitation);
    document.querySelectorAll("[data-demo-name]").forEach(button => button.addEventListener("click", () => {
        document.getElementById("invitationName").value = button.dataset.demoName;
        findInvitation();
    }));
    const setPartyAttendance = value => cards.forEach(card => {
        [...card.querySelectorAll('input[type="radio"]')].find(radio => radio.value === value).checked = true;
        updateCard(card);
    });
    document.getElementById("acceptParty").addEventListener("click", () => setPartyAttendance("Joyfully accept"));
    document.getElementById("declineParty").addEventListener("click", () => setPartyAttendance("Regretfully decline"));
    document.getElementById("changeInvitation").addEventListener("click", () => showStep(0));
    document.getElementById("reviewResponse").addEventListener("click", reviewResponse);
    document.getElementById("editResponse").addEventListener("click", () => showStep(1));
    document.getElementById("restartTrial").addEventListener("click", () => {
        form.reset();
        invitation = undefined;
        cards = [];
        guests.replaceChildren();
        document.getElementById("householdReview").replaceChildren();
        showStep(0);
    });
    form.addEventListener("submit", async event => {
        event.preventDefault();
        if (stopIfClosed()) return;
        if (currentStep === 0) findInvitation();
        else if (currentStep === 1) reviewResponse();
        else if (currentStep === 2 && !live) showStep(3);
        else if (currentStep === 2 && live) {
            const button = document.getElementById("finishTrial");
            if (button.disabled) return;
            button.disabled = true; announce("Saving your response…");
            try {
                const answers = responses().map(g => ({ id:g.id, attendance:g.attendance === "Joyfully accept" ? "accepted" : "declined", starter:g.starter, main:g.main, wine:g.wine, needs:g.diet }));
                const result = await (await api).request("guest-submit", { token:invitation.token, answers, email:email.value.trim(), song:song.value.trim() });
                document.getElementById("completeTitle").textContent = "Thank you for your RSVP";
                const text = document.getElementById("completeStage").querySelector("p");
                text.textContent = result.emailConfigured ? "Your reply has been saved. Keep this private link to make changes. A confirmation email has been queued." : "Your reply has been saved. Keep this private link if you need to make changes:";
                const link = element("a", "", "Your private amendment link");
                link.href = result.manageUrl; link.style.display = "block";
                text.append(link); showStep(3);
                text.append(element('span', 'form-help', `Please make any changes by ${deadlineLabel} (UK time). The link closes at the end of that day.`));
            } catch (error) { announce(error.message); }
            finally { button.disabled = false; }
        }
    });
    document.querySelector('label[for="invitationName"]').textContent = "Your name";
    document.getElementById("invitationNameHelp").textContent = "Enter your full name, first name or surname. If a first name or surname matches just one guest, we'll ask you to confirm it's you.";
    lookup.querySelector(".form-help").textContent = "Reply for yourself, or for everyone sharing your invitation.";
    document.querySelector(".rsvp-intro__copy > p:not(.eyebrow):not(.rsvp-deadline)").textContent = "Reply for yourself, or for everyone sharing your invitation, with individual attendance and meal choices.";
    showStep(0, false);
    if (stopIfClosed()) return;
    if (live) {
        document.querySelector(".rsvp-trial-note").hidden = true;
        document.querySelector(".trial-shortcuts").hidden = true;
        document.getElementById("reviewStage").querySelector(".form-help").textContent = "Please check the details for everyone before sending your RSVP.";
        document.getElementById("finishTrial").textContent = "Send RSVP";
        document.getElementById("restartTrial").textContent = "Find another invitation";
        document.querySelectorAll("details p").forEach(p => { if(p.textContent.includes("The household form is currently a preview using sample invitations."))p.innerHTML = p.innerHTML.replace("The household form is currently a preview using sample invitations.", ""); });
        const match = location.hash.match(/^#rsvp-edit=([a-zA-Z0-9-]+)$/);
        if (match) {
            history.replaceState(null, "", location.pathname + location.search + "#rsvp");
            (async () => {
                try {
                    announce("Opening your saved RSVP…");
                    const result = await (await api).request("guest-manage", { token:match[1] });
                    invitation = { title:result.title, guests:result.guests.map(g => g.name), guestRecords:result.guests, token:result.token };
                    email.value = result.email; song.value = result.song;
                    document.getElementById("partyTitle").textContent = result.title;
                    renderGuests(); showStep(1); document.getElementById("rsvp").scrollIntoView({ block:"start" });
                } catch (error) { announce(error.message); }
            })();
        }
    }
});
