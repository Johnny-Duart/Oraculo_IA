document.addEventListener('DOMContentLoaded', function () {
  document.querySelectorAll('[data-toggle="mobile-menu"]').forEach(function(btn){
    btn.addEventListener('click', function(){
      var menu = document.getElementById('mobile-menu');
      if (!menu) return;
      var isOpen = menu.classList.toggle('is-open');
      btn.setAttribute('aria-expanded', String(isOpen));
    });
  });
});
