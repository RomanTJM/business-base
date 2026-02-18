/**
 * Toast-уведомления и модальные окна.
 */
(function () {
  // Создаём контейнер для toast при загрузке
  var container = document.createElement('div');
  container.className = 'toast-container';
  container.id = 'toastContainer';
  document.body.appendChild(container);

  /**
   * Показывает toast-уведомление.
   * @param {string} message — текст
   * @param {'success'|'error'|'warning'} type — тип
   * @param {number} duration — время показа (мс)
   */
  window.showToast = function (message, type, duration) {
    type = type || 'success';
    duration = duration || 3500;

    var icons = { success: '✓', error: '✕', warning: '⚠' };
    var toast = document.createElement('div');
    toast.className = 'toast toast-' + type;
    toast.innerHTML = '<span>' + (icons[type] || '') + '</span><span>' + escapeHtmlSafe(message) + '</span>';

    toast.addEventListener('click', function () {
      removeToast(toast);
    });

    container.appendChild(toast);

    setTimeout(function () {
      removeToast(toast);
    }, duration);
  };

  function removeToast(el) {
    if (el.classList.contains('fade-out')) return;
    el.classList.add('fade-out');
    setTimeout(function () {
      if (el.parentNode) el.parentNode.removeChild(el);
    }, 300);
  }

  /**
   * Показывает модальное окно с историей событий.
   */
  window.showEventsModal = function (requestId) {
    fetch('/api/requests/' + requestId + '/events')
      .then(function (res) { return res.json(); })
      .then(function (events) {
        var actionLabels = {
          created: 'Создана',
          assigned: 'Назначена мастеру',
          taken: 'Взята в работу',
          completed: 'Завершена',
          canceled: 'Отменена'
        };

        var html = '';
        if (events.length === 0) {
          html = '<p style="color: #94a3b8; text-align: center;">Нет записей</p>';
        } else {
          html = '<ul class="event-log">';
          events.forEach(function (e) {
            var statusChange = '';
            if (e.old_status && e.new_status) {
              statusChange = '<span class="badge badge-' + e.old_status + '">' + (statusLabelsMap[e.old_status] || e.old_status) + '</span>' +
                ' → <span class="badge badge-' + e.new_status + '">' + (statusLabelsMap[e.new_status] || e.new_status) + '</span>';
            } else if (e.new_status) {
              statusChange = '<span class="badge badge-' + e.new_status + '">' + (statusLabelsMap[e.new_status] || e.new_status) + '</span>';
            }
            html += '<li>' +
              '<span class="event-action">' + (actionLabels[e.action] || e.action) + '</span>' +
              (statusChange ? '<div>' + statusChange + '</div>' : '') +
              (e.details ? '<span class="event-detail">' + escapeHtmlSafe(e.details) + '</span>' : '') +
              '<span class="event-meta">' + escapeHtmlSafe(e.user_name || '—') + ' · ' + formatDateSafe(e.created_at) + '</span>' +
            '</li>';
          });
          html += '</ul>';
        }

        var overlay = document.createElement('div');
        overlay.className = 'modal-overlay';
        overlay.innerHTML =
          '<div class="modal-content">' +
            '<button class="modal-close" onclick="this.closest(\'.modal-overlay\').remove()">&times;</button>' +
            '<h3>История заявки #' + requestId + '</h3>' +
            html +
          '</div>';

        overlay.addEventListener('click', function (ev) {
          if (ev.target === overlay) overlay.remove();
        });

        document.body.appendChild(overlay);
      })
      .catch(function () {
        showToast('Не удалось загрузить историю', 'error');
      });
  };

  var statusLabelsMap = {
    new: 'Новая',
    assigned: 'Назначена',
    in_progress: 'В работе',
    done: 'Выполнена',
    canceled: 'Отменена'
  };

  function escapeHtmlSafe(text) {
    if (!text) return '';
    var div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  function formatDateSafe(str) {
    if (!str) return '—';
    var parts = str.split('-');
    if (parts.length === 3) return parts[2] + '.' + parts[1] + '.' + parts[0];
    return str;
  }
})();
