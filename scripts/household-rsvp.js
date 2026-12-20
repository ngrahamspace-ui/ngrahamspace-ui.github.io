document.addEventListener("DOMContentLoaded", () => {
    const config = window.WEDDING_CONFIG || {};
    const localBackend = config.previewApi && ["localhost", "127.0.0.1"].includes(location.hostname);
    const live = !!(config.managedApi || localBackend || (config.supabaseUrl && config.publishableKey));
    const api = live ? import("./wedding-client.mjs").then(module => module.createClient(config)) : null;
    // Sample invitations only. Replace this trial with private server-side lookup
    // before adding real guests; never publish a real guest list in browser code.
    const invitations = [
        { title: "Example couple", guests: ["Alex Example", "Jamie Example"] },
        { title: "Example family", guests: ["Taylor Example", "Casey Example", "Rowan Example", "Ellis Example"] }
    ];
    const normalizeName = name => name.trim().replace(/\s+/g, " ").toLocaleLowerCase("en-GB");
    const form = document.getElementById("rsvpForm");
    const lookup = document.getElementById("lookupStage");
    const party = document.getElementById("partyStage");
    const review = document.getElementById("reviewStage");
    const complete = document.getElementById("completeStage");
    const status = document.getElementById("formStatus");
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
    const announce = message => { status.textContent = message; };
    const showStep = (step, focus = true) => {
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
        card.querySelectorAll(".meal-select-field, .menu-field, .dessert-note").forEach(item => { item.hidden = !!evening; });
        [starter, main].forEach(select => {
            select.required = accepting && !evening;
            select.disabled = !!evening;
            const description = card.querySelector(`[data-description="${select.dataset.guestField}"]`);
            description.textContent = select.selectedOptions[0]?.dataset.description || `Choose a ${select.dataset.guestField === "starter" ? "starter" : "main"} to see the dish details.`;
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
            attendance.append(element("legend", "", `Will ${name} attend?`));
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
    const findInvitation = async () => {
        if (!form.reportValidity()) return;
        const name = normalizeName(document.getElementById("invitationName").value);
        if (live) {
            const button = document.getElementById("findInvitation");
            button.disabled = true; announce("Finding your invitation…");
            try {
                const result = await (await api).request("guest-lookup", { name });
                invitation = { title: result.title, guests: result.guests.map(g => g.name), guestRecords: result.guests, token: result.token };
                email.value = ""; song.value = "";
                document.getElementById("partyTitle").textContent = result.title;
                renderGuests(); showStep(1);
            } catch (error) { announce(error.message); }
            finally { button.disabled = false; }
            return;
        }
        const matches = invitations.filter(item => item.guests.some(guest => normalizeName(guest) === name));
        if (matches.length !== 1) {
            announce(matches.length > 1
                ? "We found more than one invitation for that name. Please get in touch so we can help."
                : "We couldn’t match that sample invitation. Try Alex Example or Taylor Example.");
            return;
        }
        const [match] = matches;
        invitation = match;
        email.value = "";
        song.value = "";
        document.getElementById("partyTitle").textContent = match.title;
        renderGuests();
        showStep(1);
    };
    const responses = () => cards.map((card, index) => {
        const attendance = selectedAttendance(card);
        const accepting = attendance === "Joyfully accept";
        const dining = accepting && (!live || invitation.guestRecords[index].event === "day");
        return {
            name: invitation.guests[index], attendance,
            id: invitation.guestRecords?.[index]?.id,
            evening: live && invitation.guestRecords[index].event === "evening",
            starter: dining ? card.querySelector('[data-guest-field="starter"]').value : "",
            main: dining ? card.querySelector('[data-guest-field="main"]').value : "",
            wine: dining ? [...card.querySelectorAll('[data-guest-field="wine"]:checked')].map(control => control.value) : [],
            diet: accepting ? card.querySelector('[data-guest-field="diet"]').value.trim() : ""
        };
    });
    const reviewResponse = () => {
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
                else item.append(element("p", "", `Starter: ${guest.starter}`), element("p", "", `Main: ${guest.main}`), element("p", "", `Wine: ${guest.wine.join(", ") || "None selected"}`));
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
            } catch (error) { announce(error.message); }
            finally { button.disabled = false; }
        }
    });
    showStep(0, false);
    if (live) {
        document.querySelector(".rsvp-trial-note").hidden = true;
        document.querySelector(".trial-shortcuts").hidden = true;
        document.getElementById("invitationNameHelp").textContent = "Enter your full name exactly as it appears on your invitation.";
        document.querySelector(".rsvp-intro__copy > p:not(.eyebrow):not(.rsvp-deadline)").textContent = "One person can reply for everyone named on your invitation, with individual attendance and meal choices.";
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
