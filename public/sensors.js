const sensorElements = {
    cards: document.querySelector("#sensorCards"),
    code: document.querySelector("#triggerCode"),
    document: document.querySelector("#triggerDocument"),
    query: document.querySelector("#triggerQuery"),
    status: document.querySelector("#sensorStatusLine"),
    summary: document.querySelector("#triggerSummary")
};


async function requestJson(url, options) {
    const response = await fetch(url, options);

    if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(body.detail || body.message || `Request failed: ${response.status}`);
    }

    return response.json();
}


function sensorTagList(tags) {
    const list = document.createElement("div");
    list.className = "sensorTags";
    tags.forEach((tag) => {
        const item = document.createElement("span");
        item.textContent = tag;
        list.append(item);
    });
    return list;
}


function renderSensorCard(sensor) {
    const card = document.createElement("article");
    card.className = "sensorCard";

    const header = document.createElement("div");
    header.className = "sensorCardHeader";

    const titleWrap = document.createElement("div");
    const title = document.createElement("h3");
    title.textContent = sensor.label;
    const id = document.createElement("p");
    id.textContent = sensor.id;
    titleWrap.append(title, id);

    const type = document.createElement("span");
    type.className = "typePill";
    type.textContent = sensor.type;
    header.append(titleWrap, type);

    const meta = document.createElement("dl");
    meta.className = "sensorMeta";
    addMeta(meta, "Site", sensor.location.site);
    addMeta(meta, "Room", `${sensor.location.building} / ${sensor.location.room}`);
    addMeta(meta, "Device", `${sensor.device.vendor} ${sensor.device.model}`);
    addMeta(meta, "Unit", sensor.unit);

    const form = document.createElement("form");
    form.className = "triggerForm";
    form.innerHTML = `
        <label>
          Value override
          <input name="value" type="number" step="0.1" placeholder="Auto" inputmode="decimal" />
        </label>
        <button type="submit" class="primary">Trigger</button>
    `;

    form.addEventListener("submit", async (event) => {
        event.preventDefault();
        await triggerSensor(sensor, form);
    });

    card.append(header, meta, sensorTagList(sensor.tags), form);
    return card;
}


function addMeta(list, label, value) {
    const term = document.createElement("dt");
    term.textContent = label;
    const description = document.createElement("dd");
    description.textContent = value;
    list.append(term, description);
}


async function triggerSensor(sensor, form) {
    const button = form.querySelector("button");
    const value = form.elements.value.value;

    try {
        button.disabled = true;
        sensorElements.status.textContent = `Triggering ${sensor.id}...`;
        const data = await requestJson(`/api/sensors/${encodeURIComponent(sensor.id)}/trigger`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ value })
        });

        sensorElements.document.textContent = JSON.stringify(data.event, null, 2);
        sensorElements.query.textContent = data.queryText;
        sensorElements.code.textContent = data.codeText;
        sensorElements.summary.textContent = `${data.event._id} inserted for ${data.event.sensorId}.`;
        sensorElements.status.textContent = "Inserted a new event document into MongoDB.";
        form.reset();
    } catch (error) {
        sensorElements.status.textContent = error.message;
    } finally {
        button.disabled = false;
    }
}


async function initSensors() {
    try {
        const data = await requestJson("/api/sensors");
        sensorElements.cards.replaceChildren(...data.sensors.map(renderSensorCard));
        sensorElements.status.textContent = `${data.sensors.length} manual sensor profiles ready.`;
    } catch (error) {
        sensorElements.status.textContent = error.message;
        sensorElements.cards.textContent = error.message;
    }
}


initSensors();
