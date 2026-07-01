document.addEventListener('DOMContentLoaded', () => {
    const tabs = document.querySelectorAll('.nav-item');
    const pageTitle = document.getElementById('page-title');
    const pageDesc = document.getElementById('page-desc');
    const actionBtn = document.getElementById('action-btn');
    const dropZone = document.getElementById('drop-zone');
    const fileInput = document.getElementById('file-input');
    const fileList = document.getElementById('file-list');
    const notificationArea = document.getElementById('notification-area');
    const notificationText = document.getElementById('notification-text');
    const downloadLink = document.getElementById('download-link');
    
    // Progress Bar Elements
    const progressContainer = document.getElementById('progress-container');
    const progressText = document.getElementById('progress-text');
    const progressPercentage = document.getElementById('progress-percentage');
    const progressBar = document.getElementById('progress-bar');

    let currentMode = 'merge';
    let files = [];

    const modes = {
        'merge': {
            title: 'Merge PDFs',
            desc: 'Combine multiple PDF documents into a single file instantly.',
            btnText: 'Merge PDFs',
            multiple: true
        },
        'split': {
            title: 'Split PDF',
            desc: 'Separate a PDF into individual pages or extract specific parts.',
            btnText: 'Split PDF',
            multiple: false
        },
        'convert': {
            title: 'PDF to Image',
            desc: 'Convert your PDF pages into high-quality images.',
            btnText: 'Convert to Images',
            multiple: false
        },
        'extract': {
            title: 'Extract Text',
            desc: 'Extract raw text from your PDF document.',
            btnText: 'Extract Text',
            multiple: false
        }
    };

    // Tab Switching
    tabs.forEach(tab => {
        tab.addEventListener('click', (e) => {
            e.preventDefault();
            tabs.forEach(t => t.classList.remove('active'));
            tab.classList.add('active');
            
            currentMode = tab.dataset.tab;
            const modeInfo = modes[currentMode];
            
            pageTitle.textContent = modeInfo.title;
            pageDesc.textContent = modeInfo.desc;
            actionBtn.textContent = modeInfo.btnText;
            fileInput.multiple = modeInfo.multiple;

            // Clear state
            files = [];
            renderFiles();
            hideNotification();
        });
    });

    // File Drag & Drop
    dropZone.addEventListener('dragover', (e) => {
        e.preventDefault();
        dropZone.classList.add('dragover');
    });

    dropZone.addEventListener('dragleave', () => {
        dropZone.classList.remove('dragover');
    });

    dropZone.addEventListener('drop', (e) => {
        e.preventDefault();
        dropZone.classList.remove('dragover');
        handleFiles(e.dataTransfer.files);
    });

    fileInput.addEventListener('change', (e) => {
        handleFiles(e.target.files);
    });

    function handleFiles(newFiles) {
        const validFiles = Array.from(newFiles).filter(f => f.type === 'application/pdf');
        
        if (validFiles.length === 0) {
            showNotification('Please upload valid PDF files.', true);
            return;
        }

        if (modes[currentMode].multiple) {
            files = [...files, ...validFiles];
        } else {
            files = [validFiles[0]];
        }
        
        renderFiles();
        hideNotification();
    }

    function removeFile(index) {
        files.splice(index, 1);
        renderFiles();
    }

    function renderFiles() {
        fileList.innerHTML = '';
        files.forEach((file, index) => {
            const item = document.createElement('div');
            item.className = 'file-item';
            item.innerHTML = `
                <span>📄 ${file.name} (${(file.size / 1024 / 1024).toFixed(2)} MB)</span>
                <button class="remove-btn" onclick="removeFile(${index})">✕</button>
            `;
            fileList.appendChild(item);
        });
    }

    window.removeFile = removeFile;

    // Actions
    actionBtn.addEventListener('click', async () => {
        if (files.length === 0) {
            showNotification('Please select at least one PDF file.', true);
            return;
        }

        if (currentMode === 'merge' && files.length < 2) {
            showNotification('Please select at least two PDF files to merge.', true);
            return;
        }

        const formData = new FormData();
        files.forEach(file => {
            formData.append('files', file);
        });

        actionBtn.disabled = true;
        actionBtn.innerHTML = 'Starting...';
        hideNotification();
        
        // Show progress bar
        progressContainer.classList.remove('hidden');
        progressBar.classList.remove('indeterminate');
        progressBar.style.width = '0%';
        progressPercentage.textContent = '0%';
        progressText.textContent = 'Uploading...';

        const xhr = new XMLHttpRequest();
        xhr.open('POST', `/api/${currentMode}`, true);
        xhr.responseType = 'blob';

        xhr.upload.onprogress = (e) => {
            if (e.lengthComputable) {
                const percentComplete = Math.round((e.loaded / e.total) * 100);
                progressBar.style.width = percentComplete + '%';
                progressPercentage.textContent = percentComplete + '%';
                
                if (percentComplete === 100) {
                    progressText.textContent = 'Processing... Please wait';
                    progressBar.classList.add('indeterminate');
                }
            }
        };

        xhr.onload = () => {
            if (xhr.status >= 200 && xhr.status < 300) {
                const blob = xhr.response;
                const url = window.URL.createObjectURL(blob);
                
                progressContainer.classList.add('hidden');
                showNotification('Success! Your file is ready.');
                
                // Set up download link
                downloadLink.href = url;
                const ext = currentMode === 'convert' ? '.zip' : (currentMode === 'extract' ? '.txt' : '.pdf');
                downloadLink.download = `result_${currentMode}${ext}`;
                downloadLink.classList.remove('hidden');
            } else {
                // To read the error text from blob
                const reader = new FileReader();
                reader.onload = () => {
                    progressContainer.classList.add('hidden');
                    showNotification(reader.result || 'Processing failed', true);
                };
                reader.readAsText(xhr.response);
            }
            
            actionBtn.disabled = false;
            actionBtn.textContent = modes[currentMode].btnText;
        };

        xhr.onerror = () => {
            progressContainer.classList.add('hidden');
            showNotification('Network error occurred.', true);
            actionBtn.disabled = false;
            actionBtn.textContent = modes[currentMode].btnText;
        };

        xhr.send(formData);
    });

    function showNotification(msg, isError = false) {
        notificationText.textContent = msg;
        notificationArea.className = 'notification';
        if (isError) notificationArea.classList.add('error');
        downloadLink.classList.add('hidden');
    }

    function hideNotification() {
        notificationArea.classList.add('hidden');
    }
});
