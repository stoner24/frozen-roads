/* Frozen Roads interactive trail maps.
   Each map container: <div class="fr-map" data-races="1"> (one race) or data-races="1,2,3,4" (overview).
   A course appears automatically once races/race-N.gpx is uploaded. */
(function () {
  var CENTER = [40.4809, -111.5010]; // Soldier Hollow Nordic Center, Midway UT
  var COLORS = { 1: '#FF7A33', 2: '#9FD8F5', 3: '#F2E14C', 4: '#FF5C8A' };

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

  function dot(color) {
    return L.divIcon({
      className: '',
      html: '<span style="display:block;width:14px;height:14px;border-radius:50%;background:' + color +
        ';border:3px solid #0A1520;box-shadow:0 0 0 2px ' + color + '"></span>',
      iconSize: [20, 20], iconAnchor: [10, 10]
    });
  }

  function setStatus(box, html) {
    var s = box.parentNode.querySelector('.fr-map-status');
    if (s) s.innerHTML = html;
  }

  function build(box) {
    var races = (box.getAttribute('data-races') || '').split(',').filter(Boolean);
    var single = races.length === 1;
    var map = L.map(box, { scrollWheelZoom: false, zoomControl: true }).setView(CENTER, 14);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 18, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
    }).addTo(map);
    L.tileLayer('https://tiles.opensnowmap.org/pistes/{z}/{x}/{y}.png', {
      maxZoom: 18, opacity: 0.95, attribution: 'Ski trails &copy; <a href="https://www.opensnowmap.org">OpenSnowMap</a>'
    }).addTo(map);
    L.marker(CENTER, { icon: dot('#FFFFFF'), title: 'Soldier Hollow Nordic Center' })
      .addTo(map).bindPopup('<strong>Soldier Hollow Nordic Center</strong><br>Check-in &amp; start/finish area');

    var bounds = [], found = [];
    var pending = races.length;
    races.forEach(function (n) {
      fetch('races/race-' + n + '.gpx', { cache: 'no-store' })
        .then(function (r) { if (!r.ok) throw 0; return r.text(); })
        .then(function (t) {
          var pts = parseGpx(t);
          if (pts.length < 2) throw 0;
          var color = COLORS[n] || '#FF7A33';
          L.polyline(pts, { color: '#0A1520', weight: 9, opacity: 0.6 }).addTo(map);
          L.polyline(pts, { color: color, weight: 5, opacity: 1 }).addTo(map)
            .bindPopup('<strong>Race #' + n + ' course</strong><br>' + miles(pts).toFixed(2) + ' mi per lap');
          L.marker(pts[0], { icon: dot(color), title: 'Start / finish' }).addTo(map)
            .bindPopup('<strong>Race #' + n + '</strong> start / finish');
          bounds = bounds.concat(pts);
          found.push({ n: n, mi: miles(pts), color: color });
        })
        .catch(function () {})
        .then(function () {
          if (--pending > 0) return;
          if (bounds.length) map.fitBounds(bounds, { padding: [24, 24] });
          found.sort(function (a, b) { return a.n - b.n; });
          if (single) {
            setStatus(box, found.length
              ? 'Race #' + races[0] + ' course: <strong style="color:#FFFFFF">' + found[0].mi.toFixed(2) + ' mi per lap</strong> · tap the course for details'
              : 'Course announced the week of the race. Map shows the Soldier Hollow trail network.');
          } else {
            setStatus(box, found.length
              ? found.map(function (f) {
                  return '<span style="display:inline-flex;align-items:center;gap:6px;margin-right:16px"><span style="width:14px;height:4px;border-radius:2px;background:' +
                    f.color + '"></span>Race #' + f.n + ' · ' + f.mi.toFixed(2) + ' mi</span>';
                }).join('')
              : 'Courses are announced the week of each race. Map shows the Soldier Hollow trail network.');
          }
        });
    });
    if (!races.length) setStatus(box, '');
  }

  function init() {
    if (!window.L) return;
    var boxes = document.querySelectorAll('.fr-map');
    for (var i = 0; i < boxes.length; i++) build(boxes[i]);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
