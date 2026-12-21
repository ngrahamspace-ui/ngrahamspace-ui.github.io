// Keep this guide in sync with the static fallback in _preview/index.html.
// It also updates older wedding markup after the protected page is unlocked.
const accommodationGuideHTML = `
            <div class="section-heading">
                <p class="eyebrow">Arrive, settle in, celebrate</p>
                <h2 id="accommodation-title">Places to Stay</h2>
                <p>Joining us the night before? Start here for Tuesday 8 June 2027.</p>
            </div>
            <div class="stay-planning" aria-label="Accommodation for each night">
                <article><p class="eyebrow">Tuesday 8 June</p><h3>The night before</h3><p>Please arrange your own stay for the night before the wedding. Airbnb and the hotels below are useful starting points for <strong>8–9 June</strong>. Adjust your dates on the booking site for a longer stay.</p></article>
                <article><p class="eyebrow">Wednesday 9 June</p><h3>The wedding night</h3><p>We’re allocating Eastington Park’s rooms to family and friends ourselves and will contact guests individually about their room arrangements. Please <a href="#faq-contact">check with us</a> if you’re unsure before booking elsewhere for the wedding night.</p></article>
            </div>
            <div class="stay-browser">
                <div class="stay-map-panel">
                    <div class="stay-map-heading"><p class="eyebrow">Explore the area</p><h3 id="stayMapHeading">Eastington &amp; nearby stays</h3><p id="stayMapStatus" role="status" aria-live="polite">Explore the map or choose a place from the list.</p></div>
                    <iframe id="stayMap" title="Interactive map of accommodation near Eastington Park" src="https://www.google.com/maps?q=accommodation+near+Eastington+Park+Gloucestershire&amp;z=12&amp;output=embed" loading="lazy" referrerpolicy="no-referrer-when-downgrade" allowfullscreen></iframe>
                    <div class="stay-map-footer"><button type="button" class="text-link" id="showAllStays">Explore nearby stays</button><a id="openStayMap" class="text-link" href="https://www.google.com/maps/search/?api=1&amp;query=accommodation+near+Eastington+Park+Gloucestershire" target="_blank" rel="noopener">Open larger map</a></div>
                    <div class="stay-booking-tip"><h4>A little booking advice</h4><p>Start with the hotel’s own website. If a comparison site shows no rooms, it’s worth checking directly with the hotel as well.</p><p>If you’re moving to Eastington Park on Wednesday, check your Tuesday accommodation’s checkout time and allow time to get ready and travel to the church for <strong>12:15pm</strong>.</p></div>
                </div>
                <div class="stay-list-panel">
                    <div class="stay-search" id="staySearch" aria-labelledby="staySearchTitle">
                        <h3 id="staySearchTitle">Find your night-before stay</h3>
                        <a class="button button--dark" data-stay-booking="Eastington, Stonehouse, Gloucestershire" href="https://www.booking.com/searchresults.html?ss=Eastington%2C%20Stonehouse%2C%20Gloucestershire&amp;checkin=2027-06-08&amp;checkout=2027-06-09&amp;group_adults=2&amp;group_children=0&amp;no_rooms=1" target="_blank" rel="noopener">Explore stays on Booking.com</a>
                        <p class="stay-search-note">Adjust your dates, guests and rooms on Booking.com.</p>
                    </div>
                    <div class="stay-cards">
                        <article class="stay-card stay-card--text stay-card--featured">
                            <div class="stay-card-copy"><p class="stay-category">Start here · Eastington &amp; nearby villages</p><h3>Airbnb &amp; village stays</h3><p>A useful option for couples, families or friends sharing. Look around Eastington and widen the map to Whitminster, Standish and Stonehouse for more choice. Check that the property accepts a one-night stay.</p><div class="stay-card-actions"><a class="button button--dark" data-stay-airbnb="search" href="https://www.airbnb.co.uk/s/homes?query=Eastington%2C%20Stonehouse%2C%20Gloucestershire%2C%20United%20Kingdom&amp;checkin=2027-06-08&amp;checkout=2027-06-09&amp;adults=2" target="_blank" rel="noopener">Explore Airbnb stays</a><button type="button" class="text-link" data-stay-map="Eastington, Stonehouse, Gloucestershire" data-stay-name="Eastington village & nearby stays" aria-controls="stayMap">Explore the village on the map</button></div>
                            </div>
                        </article>
                        <div class="stay-group-heading"><h3>Hotels &amp; inns nearby</h3><p>Check directly with the hotel for your dates.</p></div>
                        <article class="stay-card">
                            <img src="assets/stays/stonehouse-court.jpg" alt="Stonehouse Court Hotel" loading="lazy" width="600" height="450">
                            <div class="stay-card-copy"><p class="stay-category">Country-house stay · Stonehouse</p><h3>Stonehouse Court Hotel</h3><p>A nearby country-house hotel with rooms in the main house, garden wing and Little Court. Its own booking system is a good place to check room choices for the night before.</p><div class="stay-card-actions"><a class="button button--dark" href="https://www.stonehousecourt.co.uk/" target="_blank" rel="noopener">Check the hotel website</a><button type="button" class="text-link" data-stay-map="Stonehouse Court Hotel, Bristol Road, Stonehouse GL10 3RA" data-stay-name="Stonehouse Court Hotel" aria-controls="stayMap">Show on map</button><a class="stay-official" href="tel:+441453794950">Call the hotel</a></div></div>
                        </article>
                        <article class="stay-card">
                            <img src="assets/stays/stroud-hotel.jpg" alt="A guest room at The Stroud Hotel" loading="lazy" width="600" height="450">
                            <div class="stay-card-copy"><p class="stay-category">Town-centre stay · Stroud</p><h3>The Stroud Hotel</h3><p>A hotel beside Stroud station, useful if you’re arriving by train. Check its own website for cosy rooms, family rooms and suites, then arrange transport to Eastington.</p><div class="stay-card-actions"><a class="button button--dark" href="https://thestroudcotswolds.co.uk/book-now/" target="_blank" rel="noopener">Check the hotel website</a><button type="button" class="text-link" data-stay-map="The Stroud Hotel, Station Road, Stroud GL5 3AP" data-stay-name="The Stroud Hotel" aria-controls="stayMap">Show on map</button><a class="stay-official" href="tel:+441453703366">Call the hotel</a></div></div>
                        </article>
                        <article class="stay-card stay-card--text">
                            <div class="stay-card-copy"><p class="stay-category">Hotel stay &middot; Eastington / Stonehouse</p><h3>Travelodge Stonehouse</h3><p>On the A419 near M5 Junction 13, with double and family rooms. Limited free parking is available on a first-come, first-served basis. Check your dates and room options directly with Travelodge.</p><div class="stay-card-actions"><a class="button button--dark" href="https://www.travelodge.co.uk/hotels/99/Stonehouse-hotel" target="_blank" rel="noopener">Check Travelodge</a><button type="button" class="text-link" data-stay-map="Travelodge Stonehouse, A419 Eastington, Nr Stroud GL10 3SQ" data-stay-name="Travelodge Stonehouse" aria-controls="stayMap">Show on map</button></div></div>
                        </article>
                        <article class="stay-card">
                            <img src="assets/stays/holiday-inn-express.jpg" alt="Holiday Inn Express Gloucester – South" loading="lazy" width="600" height="450">
                            <div class="stay-card-copy"><p class="stay-category">Hotel stay · Gloucester South</p><h3>Holiday Inn Express Gloucester – South</h3><p>A hotel near M5 Junction 12, with breakfast and parking included. Allow for a drive or prebooked taxi to Eastington. Check dates and room types directly with IHG.</p><div class="stay-card-actions"><a class="button button--dark" href="https://www.ihg.com/holidayinnexpress/hotels/gb/en/gloucester/glcuk/hoteldetail" target="_blank" rel="noopener">Check directly with IHG</a><button type="button" class="text-link" data-stay-map="Holiday Inn Express Gloucester South, Waterwells Business Park, Quedgeley GL2 2AB" data-stay-name="Holiday Inn Express Gloucester – South" aria-controls="stayMap">Show on map</button></div></div>
                        </article>
                        <article class="stay-card stay-card--text"><div class="stay-card-copy"><p class="stay-category">Hotel stay · Stroud</p><h3>Premier Inn Stroud</h3><p>A straightforward overnight option with free parking. Book through Premier Inn’s own website. The hotel currently advises that all rooms are reached by stairs, so check with them first if step-free access is important.</p><div class="stay-card-actions"><a class="button button--dark" href="https://www.premierinn.com/gb/en/hotels/england/gloucestershire/stroud/stroud.html" target="_blank" rel="noopener">Check Premier Inn</a><button type="button" class="text-link" data-stay-map="Premier Inn Stroud hotel, Stratford Road, Stroud GL5 4AF" data-stay-name="Premier Inn Stroud" aria-controls="stayMap">Show on map</button></div></div></article>
                    </div>
                </div>
            </div>`;

document.addEventListener("DOMContentLoaded", () => {
    const section = document.getElementById("accommodation");
    if (!section) return;
    if (section.dataset.stayGuide !== "night-before-travelodge-2027") {
        section.innerHTML = accommodationGuideHTML;
        section.dataset.stayGuide = "night-before-travelodge-2027";
    }
    document.querySelectorAll("#questions details").forEach(details => {
        if (details.querySelector("summary")?.textContent === "Where can I stay?") {
            details.querySelector("p").innerHTML = 'For <strong>Tuesday 8 June, the night before the wedding</strong>, see our <a href="#accommodation">Places to Stay</a> guide for Airbnb, hotels and inns. We’re allocating Eastington Park’s rooms separately for the wedding night and will contact guests individually. Please <a href="#faq-contact">check with us</a> if you’re unsure about your room arrangements.';
        }
    });
    const map = document.getElementById("stayMap");
    const mapHeading = document.getElementById("stayMapHeading");
    const mapStatus = document.getElementById("stayMapStatus");
    const openMap = document.getElementById("openStayMap");
    const mapButtons = document.querySelectorAll("[data-stay-map]");
    const allStays = "accommodation near Eastington Park Gloucestershire";

    const showMap = (query, name) => {
        const url = new URL("https://www.google.com/maps");
        url.search = new URLSearchParams({ q: query, z: query === allStays ? "12" : "15", output: "embed" });
        map.src = url.href;
        map.title = `Interactive map: ${name}`;
        mapHeading.textContent = name;
        mapStatus.textContent = query === allStays ? "Explore the map or choose a place from the list." : `Showing ${name} on the map.`;
        const fullMap = new URL("https://www.google.com/maps/search/");
        fullMap.search = new URLSearchParams({ api: "1", query });
        openMap.href = fullMap.href;
        mapButtons.forEach(button => button.setAttribute("aria-pressed", String(button.dataset.stayMap === query)));
    };
    mapButtons.forEach(button => {
        button.setAttribute("aria-pressed", "false");
        button.addEventListener("click", () => {
            showMap(button.dataset.stayMap, button.dataset.stayName);
            if (window.matchMedia("(max-width: 920px)").matches) {
                mapHeading.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
            }
        });
    });
    document.getElementById("showAllStays").addEventListener("click", () => showMap(allStays, "Eastington & nearby stays"));
});
