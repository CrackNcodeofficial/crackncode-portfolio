(function(){
  var $ = function(s, r){ return (r || document).querySelector(s); };
  var $$ = function(s, r){ return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  /* mobile menu */
  var menu = $('#at-menu');
  var burger = $('[data-at-menu]');
  if (menu && burger){
    burger.addEventListener('click', function(){
      var open = menu.classList.toggle('open');
      burger.setAttribute('aria-expanded', String(open));
      burger.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    });
    $$('a', menu).forEach(function(a){
      a.addEventListener('click', function(){
        menu.classList.remove('open');
        burger.setAttribute('aria-expanded', 'false');
      });
    });
  }

  /* search */
  var bar = $('[data-at-searchbar]');
  var q = $('[data-at-q]');
  var results = $('[data-at-results]');
  var index = [
    ['Home', '#top', 'Overview'],
    ['My Ventures', '#ventures', 'CrackNCode, WebSaver, SAEH, C Jobs, Medifisab, Akhara'],
    ['Featured Projects', '#projects', 'Premium, Eye Hospital, C Jobs, Medifisab, Akhara'],
    ['My Journey', '#journey', '2014 — 2025 milestones'],
    ['Skills & Expertise', '#skills', 'React, Next.js, Node.js, PHP, Laravel, Figma'] ,
    ['About Me', '#about', 'Problem solver and product builder'],
    ['Reviews', '#reviews', 'Client feedback'],
    ['Contact', '#contact', 'Book a meeting']
  ];
  function renderResults(term){
    term = term.trim().toLowerCase();
    var list = index.filter(function(x){
      return !term || (x[0] + ' ' + x[2]).toLowerCase().indexOf(term) > -1;
    }).slice(0, 6);
    results.innerHTML = list.length
      ? list.map(function(x){
          return '<li><a href="' + x[1] + '"><span>' + x[0] + '<br><small>' + x[2] + '</small></span><svg class="at-i"><use href="#i-arrow"/></svg></a></li>';
        }).join('')
      : '<li class="at-search-empty">No matches. Try "projects" or "skills".</li>';
  }
  function openSearch(){
    if (!bar) return;
    bar.hidden = false;
    renderResults('');
    if (q){
      q.value = '';
      setTimeout(function(){ q.focus(); }, 30);
    }
  }
  function closeSearch(){ if (bar) bar.hidden = true; }
  $$('[data-at-search]').forEach(function(b){ b.addEventListener('click', function(){ bar.hidden ? openSearch() : closeSearch(); }); });
  var searchClose = $('[data-at-searchclose]');
  if (searchClose) searchClose.addEventListener('click', closeSearch);
  if (q) q.addEventListener('input', function(){ renderResults(q.value); });
  if (results) results.addEventListener('click', function(e){ if (e.target.closest('a')) closeSearch(); });
  document.addEventListener('keydown', function(e){ if (e.key === 'Escape') closeSearch(); });

  /* theme */
  var themeBtn = $('[data-at-theme]');
  try{
    if (localStorage.getItem('at_theme') === 'dark') document.body.classList.add('at-dark');
  }catch(e){}
  if (themeBtn){
    themeBtn.addEventListener('click', function(){
      var dark = document.body.classList.toggle('at-dark');
      try{ localStorage.setItem('at_theme', dark ? 'dark' : 'light'); }catch(e){}
    });
  }

  /* featured projects (managed from the admin panel) */
  function esc(v){
    return String(v == null ? '' : v).replace(/[&<>"']/g, function(c){
      return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];
    });
  }
  function safeHref(h){
    h = String(h || '').trim();
    return /^(https?:\/\/|#|\/(?!\/))/i.test(h) ? h : '';
  }
  var projectRow = $('.at-project-row[data-at-carousel="projects"]');
  var projectList = window.ccContent && Array.isArray(window.ccContent.projects) ? window.ccContent.projects : null;
  if (projectRow && projectList){
    projectRow.innerHTML = projectList.map(function(d){
      var tags = (Array.isArray(d.tags) ? d.tags : []).filter(Boolean).map(function(t){
        return '<small>' + esc(t) + '</small>';
      }).join('');
      var href = safeHref(d.href);
      var open = href ? '<a class="at-project" href="' + esc(href) + '"' + (d.external === false ? '' : ' target="_blank" rel="noopener"') + '>' : '<div class="at-project">';
      var close = href ? '</a>' : '</div>';
      return open
        + '<span class="at-project-media">'
        + (d.image ? '<img src="' + esc(d.image) + '" alt="' + esc(d.alt || d.title || '') + '" loading="lazy">' : '')
        + '<i><svg class="at-i"><use href="#i-ext"/></svg></i></span>'
        + '<b>' + esc(d.title || '') + '</b>'
        + (tags ? '<span class="at-tags">' + tags + '</span>' : '')
        + close;
    }).join('');
  }

  /* carousels */
  $$('[data-at-carousel]').forEach(function(row){
    var key = row.getAttribute('data-at-carousel');
    $$('[data-at-prev="' + key + '"], [data-at-next="' + key + '"]').forEach(function(btn){
      btn.addEventListener('click', function(){
        var dir = btn.hasAttribute('data-at-next') ? 1 : -1;
        row.scrollBy({ left: dir * Math.max(220, row.clientWidth * 0.72), behavior: 'smooth' });
      });
    });
  });

  /* story */
  var story = $('[data-at-story]');
  if (story) story.addEventListener('click', function(){
    var j = $('#journey');
    if (j) j.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  /* reveal */
  var reveal = $$('.at-head-row, .at-venture, .at-project, .at-timeline, .at-tech, .at-learn, .at-about-photo, .at-about-copy, .at-features li, .at-review, .at-cta-copy, .at-cta-quote, .at-trusted-row');
  reveal.forEach(function(el){ el.setAttribute('data-at-reveal', ''); });
  if ('IntersectionObserver' in window){
    var io = new IntersectionObserver(function(entries){
      entries.forEach(function(en){
        if (en.isIntersecting){
          en.target.classList.add('in');
          io.unobserve(en.target);
        }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    reveal.forEach(function(el){ io.observe(el); });
  } else {
    reveal.forEach(function(el){ el.classList.add('in'); });
  }

  /* active nav */
  var links = $$('#at-menu a');
  var sections = links.map(function(a){ return document.querySelector(a.getAttribute('href')); });
  if ('IntersectionObserver' in window){
    var navio = new IntersectionObserver(function(entries){
      entries.forEach(function(en){
        if (!en.isIntersecting) return;
        var i = sections.indexOf(en.target);
        if (i < 0) return;
        links.forEach(function(a){ a.classList.remove('on'); });
        links[i].classList.add('on');
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    sections.forEach(function(s){ if (s) navio.observe(s); });
  }

  /* year */
  $$('[data-at-year]').forEach(function(el){ el.textContent = String(new Date().getFullYear()); });
})();
