/* Frozen Roads interactive trail maps.
   Map containers: <div class="fr-map" data-races="1"> (one race) or data-races="1,2,3,4" (overview).
   Soldier Hollow trails come from soho-trails.geojson (traced from the official Soldier Hollow
   winter trail map). A race course appears automatically once races/race-N.gpx is uploaded. */
(function () {
  var CENTER = [40.48094, -111.50056]; // Soldier Hollow Nordic Center lodge
  var COURSE = { 1: '#FF7A33', 2: '#E040FB', 3: '#F2C200', 4: '#FF3D6E' };
  var TRAIL = { green: '#2FA84F', blue: '#1D6FD1', black: '#111111' };
  var trailsData = null, trailsLoading = null;

  function loadTrails() {
    if (trailsLoading) return trailsLoading;
    trailsLoading = fetch('soho-trails.geojson').then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) { trailsData = j; return j; }).catch(function () { return null; });
    return trailsLoading;
  }

  function miles(pts) {
    var R = 3958.8, d = 0;
    for (var i = 1; i < pts.length; i++) {
      var a = pts[i - 1], b = pts[i];
      var dLat = (b[0] - a[0]) * Math.PI / 180, dLon = (b[1] - a[1]) * Math.PI / 180;
      var h = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(a[0] * Math.PI / 180) * Math.cos(b[0] * Math.PI / 180) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
      d += 2 * R * Math.asin(Math.sqrt(h));
    }
    return d;
  }

  function parseGpx(text) {
    var xml = new DOMParser().parseFromString(text, 'application/xml');
    var nodes = xml.getElementsByTagName('trkpt');
    if (!nodes.length) nodes = xml.getElementsByTagName('rtept');
    var pts = [];
    for (var i = 0; i < nodes.length; i++) {
      var lat = parseFloat(nodes[i].getAttribute('lat')), lon = parseFloat(nodes[i].getAttribute('lon'));
      if (!isNaN(lat) && !isNaN(lon)) pts.push([lat, lon]);
    }
    return pts;
  }

  function dot(color, size) {
    size = size || 14;
    return L.divIcon({
      className: '',
      html: '<span style="display:block;width:' + size + 'px;height:' + size + 'px;border-radius:50%;background:' + color +
        ';border:3px solid #0A1520;box-shadow:0 0 0 2px ' + color + '"></span>',
      iconSize: [size + 6, size + 6], iconAnchor: [(size + 6) / 2, (size + 6) / 2]
    });
  }

  function finish() {
    // checkered finish-line flag
    var sq = '', size = 6;
    for (var r = 0; r < 4; r++) for (var c = 0; c < 5; c++)
      sq += '<rect x="' + (8 + c * size) + '" y="' + (4 + r * size) + '" width="' + size + '" height="' + size + '" fill="' + ((r + c) % 2 ? '#FFFFFF' : '#0A1520') + '"/>';
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="44" height="44" viewBox="0 0 44 44">' +
      '<circle cx="22" cy="22" r="21" fill="#FF7A33" stroke="#0A1520" stroke-width="2"/>' +
      '<g transform="translate(4.5,7.5) scale(0.8)"><rect x="6" y="2" width="2.5" height="30" rx="1" fill="#0A1520"/>' +
      '<rect x="8" y="4" width="30" height="24" fill="#FFFFFF" stroke="#0A1520" stroke-width="1.5"/>' + sq + '</g></svg>';
    return L.divIcon({ className: '', html: svg, iconSize: [44, 44], iconAnchor: [22, 22], popupAnchor: [0, -20] });
  }

  function parking() {
    return L.divIcon({ className: '', iconSize: [30, 30], iconAnchor: [15, 15], popupAnchor: [0, -14],
      html: '<span style="display:flex;align-items:center;justify-content:center;width:26px;height:26px;border-radius:6px;background:#1D4ED8;' +
        'border:2px solid #FFFFFF;box-shadow:0 1px 3px rgba(0,0,0,.4);color:#FFFFFF;font:800 16px/1 Inter,system-ui,sans-serif">P</span>' });
  }

  function label(text) {
    return L.divIcon({
      className: 'fr-trail-label',
      html: '<span>' + text + '</span>', iconSize: null
    });
  }

  function setStatus(box, html) {
    var s = box.parentNode.querySelector('.fr-map-status');
    if (s) s.innerHTML = html;
  }

  function addStyles() {
    if (document.getElementById('fr-map-css')) return;
    var css = document.createElement('style'); css.id = 'fr-map-css';
    css.textContent =
      '.fr-trail-label span{display:inline-block;transform:translate(-50%,-50%);white-space:nowrap;font:700 11px/1 Inter,system-ui,sans-serif;' +
      'color:#0A1520;background:rgba(255,255,255,.88);padding:3px 6px;border-radius:4px;box-shadow:0 1px 2px rgba(0,0,0,.25);pointer-events:none}' +
      '.fr-map .leaflet-control-layers{font:13px Inter,system-ui,sans-serif}' +
      '.fr-legend{background:rgba(255,255,255,.94);color:#0A1520;padding:8px 10px;border-radius:6px;font:12px/1.5 Inter,system-ui,sans-serif;box-shadow:0 1px 4px rgba(0,0,0,.3)}' +
      '.fr-legend i{display:inline-block;width:18px;height:4px;border-radius:2px;margin-right:6px;vertical-align:middle}';
    document.head.appendChild(css);
  }

  function build(box, trails) {
    var races = (box.getAttribute('data-races') || '').split(',').filter(Boolean);
    var single = races.length === 1;
    var map = L.map(box, { scrollWheelZoom: false, zoomControl: true }).setView(CENTER, 15);
    var base = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 18, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
    }).addTo(map);
    var snow = L.tileLayer('https://tiles.opensnowmap.org/pistes/{z}/{x}/{y}.png', {
      maxZoom: 18, opacity: 0.9, attribution: 'Ski trails &copy; <a href="https://www.opensnowmap.org">OpenSnowMap</a>'
    });

    var official = L.layerGroup(), labels = L.layerGroup(), trailBounds = [];
    if (trails) {
      trails.features.forEach(function (f) {
        var g = f.geometry, p = f.properties || {};
        if (g.type === 'LineString') {
          var ll = g.coordinates.map(function (c) { return [c[1], c[0]]; });
          trailBounds = trailBounds.concat(ll);
          L.polyline(ll, { color: '#FFFFFF', weight: 7, opacity: 0.85, interactive: false }).addTo(official);
          L.polyline(ll, { color: TRAIL[p.kind] || '#555', weight: 3.5, opacity: 1, interactive: false }).addTo(official);
        } else if (g.type === 'Point' && p.label) {
          L.marker([g.coordinates[1], g.coordinates[0]], {
            icon: label(p.label + (p.km ? ' · ' + p.km + ' km' : '')), interactive: false, keyboard: false
          }).addTo(labels);
        } else if (g.type === 'Point' && p.poi) {
          L.marker([g.coordinates[1], g.coordinates[0]], { icon: p.icon === 'finish' ? finish() : p.icon === 'parking' ? parking() : dot('#FFFFFF', 12), title: p.poi, zIndexOffset: p.icon === 'finish' ? 500 : 0 })
            .addTo(official).bindPopup('<strong>' + p.poi + '</strong>' + (p.desc ? '<br>' + p.desc : ''));
        }
      });
      official.addTo(map);
      L.control.layers(
        { 'Street map': base },
        { 'Soldier Hollow trails': official, 'Trail names': labels, 'OpenSnowMap trails': snow },
        { collapsed: true, position: 'topright' }
      ).addTo(map);
      var legend = L.control({ position: 'bottomleft' });
      legend.onAdd = function () {
        var d = L.DomUtil.create('div', 'fr-legend');
        d.innerHTML = '<strong>Soldier Hollow trails</strong><br>' +
          '<i style="background:' + TRAIL.green + '"></i>Green trails<br>' +
          '<i style="background:' + TRAIL.blue + '"></i>Blue trails<br>' +
          '<i style="background:' + TRAIL.black + '"></i>Roller Coaster &amp; Olympic';
        return d;
      };
      legend.addTo(map);
      var showLabels = function () {
        if (map.getZoom() >= 16) { if (!map.hasLayer(labels)) labels.addTo(map); }
        else if (map.hasLayer(labels)) map.removeLayer(labels);
      };
      map.on('zoomend', showLabels);
      if (trailBounds.length) map.fitBounds(trailBounds, { padding: [10, 10] });
      showLabels();
    } else {
      snow.addTo(map);
      L.marker(CENTER, { icon: dot('#FFFFFF'), title: 'Soldier Hollow Nordic Center' })
        .addTo(map).bindPopup('<strong>Soldier Hollow Nordic Center</strong><br>Check-in &amp; start/finish area');
    }

    var bounds = [], found = [], pending = races.length;
    races.forEach(function (n) {
      fetch('races/race-' + n + '.gpx', { cache: 'no-store' })
        .then(function (r) { if (!r.ok) throw 0; return r.text(); })
        .then(function (t) {
          var pts = parseGpx(t);
          if (pts.length < 2) throw 0;
          var color = COURSE[n] || '#FF7A33';
          L.polyline(pts, { color: '#0A1520', weight: 10, opacity: 0.7 }).addTo(map);
          L.polyline(pts, { color: color, weight: 6, opacity: 1 }).addTo(map)
            .bindPopup('<strong>Race #' + n + ' course</strong><br>' + miles(pts).toFixed(2) + ' mi per lap');
          L.marker(pts[0], { icon: dot(color), title: 'Start / finish' }).addTo(map)
            .bindPopup('<strong>Race #' + n + '</strong> start / finish');
          bounds = bounds.concat(pts);
          found.push({ n: n, mi: miles(pts), color: color });
        })
        .catch(function () {})
        .then(function () {
          if (--pending > 0) return;
          if (bounds.length) map.fitBounds(bounds, { padding: [30, 30] });
          found.sort(function (a, b) { return a.n - b.n; });
          var note = ' Trails traced from the Soldier Hollow winter trail map; positions are approximate.';
          if (single) {
            setStatus(box, (found.length
              ? 'Race #' + races[0] + ' course: <strong style="color:#FFFFFF">' + found[0].mi.toFixed(2) + ' mi per lap</strong> · tap the course for details.'
              : 'Course announced the week of the race.') + note);
          } else {
            setStatus(box, (found.length
              ? found.map(function (f) {
                  return '<span style="display:inline-flex;align-items:center;gap:6px;margin-right:16px"><span style="width:14px;height:4px;border-radius:2px;background:' +
                    f.color + '"></span>Race #' + f.n + ' · ' + f.mi.toFixed(2) + ' mi</span>';
                }).join('') + '<br>'
              : 'Courses are announced the week of each race.') + note);
          }
        });
    });
  }

  function init() {
    if (!window.L) return;
    addStyles();
    loadTrails().then(function (trails) {
      var boxes = document.querySelectorAll('.fr-map');
      for (var i = 0; i < boxes.length; i++) build(boxes[i], trails);
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
