const editor = document.getElementById('content');
        document.querySelectorAll('[data-mark]').forEach(button => button.addEventListener('click', () => {
            const mark = button.dataset.mark;
            const start = editor.selectionStart, end = editor.selectionEnd;
            const selected = editor.value.slice(start, end);
            editor.setRangeText(mark + selected + mark, start, end, 'end');
            editor.focus();
            editor.setSelectionRange(start + mark.length, end + mark.length);
            editor.dispatchEvent(new Event('input'));
        }));
        // Simple word counter
        document.getElementById('content').addEventListener('input', function(e) {
            const text = e.target.value.trim();
            const words = text ? text.split(/\s+/).length : 0;
            document.getElementById('wordCount').textContent = 'Word Count: ' + words;
        });
        editor.dispatchEvent(new Event('input'));
