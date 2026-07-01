from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse, Response
import uvicorn
from pypdf import PdfWriter, PdfReader
import pdfplumber
from pdf2image import convert_from_path
import os
import shutil
from pathlib import Path
import tempfile
import zipfile
import io

app = FastAPI(title="PDF Automator Studio")

# Create a temporary directory for processing files
TEMP_DIR = Path(tempfile.gettempdir()) / "pdf_studio"
TEMP_DIR.mkdir(exist_ok=True)

# Mount the static files (frontend)
FRONTEND_DIR = Path(__file__).parent.parent / "frontend"

@app.get("/")
async def read_index():
    return FileResponse(FRONTEND_DIR / "index.html")

# Define API routes

@app.post("/api/merge")
async def merge_pdfs(files: list[UploadFile] = File(...)):
    if len(files) < 2:
        raise HTTPException(status_code=400, detail="At least two files are required for merging.")
    
    merger = PdfWriter()
    temp_files = []
    
    try:
        # Save uploaded files temporarily
        for file in files:
            temp_path = TEMP_DIR / file.filename
            with open(temp_path, "wb") as buffer:
                shutil.copyfileobj(file.file, buffer)
            merger.append(str(temp_path))
            temp_files.append(temp_path)
            
        output_path = TEMP_DIR / "merged_output.pdf"
        with open(output_path, "wb") as f:
            merger.write(f)
            
        return FileResponse(
            path=output_path,
            filename="merged_output.pdf",
            media_type="application/pdf"
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
    finally:
        # Cleanup input files
        for p in temp_files:
            try:
                os.remove(p)
            except:
                pass

@app.post("/api/split")
async def split_pdf(files: list[UploadFile] = File(...)):
    if not files:
        raise HTTPException(status_code=400, detail="No file uploaded.")
    
    file = files[0]
    temp_path = TEMP_DIR / file.filename
    try:
        with open(temp_path, "wb") as buffer:
            shutil.copyfileobj(file.file, buffer)
            
        reader = PdfReader(str(temp_path))
        
        # We will return a ZIP file containing all pages
        zip_buffer = io.BytesIO()
        with zipfile.ZipFile(zip_buffer, "w") as zip_file:
            for i in range(len(reader.pages)):
                writer = PdfWriter()
                writer.add_page(reader.pages[i])
                page_path = TEMP_DIR / f"page_{i+1}.pdf"
                with open(page_path, "wb") as f:
                    writer.write(f)
                zip_file.write(page_path, f"page_{i+1}.pdf")
                os.remove(page_path)
                
        zip_buffer.seek(0)
        return Response(
            content=zip_buffer.getvalue(),
            media_type="application/zip",
            headers={"Content-Disposition": "attachment; filename=split_pages.zip"}
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
    finally:
        try:
            os.remove(temp_path)
        except:
            pass

@app.post("/api/convert")
async def convert_to_images(files: list[UploadFile] = File(...)):
    if not files:
        raise HTTPException(status_code=400, detail="No file uploaded.")
    
    file = files[0]
    temp_path = TEMP_DIR / file.filename
    try:
        with open(temp_path, "wb") as buffer:
            shutil.copyfileobj(file.file, buffer)
            
        # Needs poppler installed on the system, otherwise this might fail.
        # But we'll try it.
        images = convert_from_path(str(temp_path))
        
        zip_buffer = io.BytesIO()
        with zipfile.ZipFile(zip_buffer, "w") as zip_file:
            for i, image in enumerate(images):
                img_path = TEMP_DIR / f"page_{i+1}.png"
                image.save(img_path, "PNG")
                zip_file.write(img_path, f"page_{i+1}.png")
                os.remove(img_path)
                
        zip_buffer.seek(0)
        return Response(
            content=zip_buffer.getvalue(),
            media_type="application/zip",
            headers={"Content-Disposition": "attachment; filename=images.zip"}
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
    finally:
        try:
            os.remove(temp_path)
        except:
            pass

@app.post("/api/extract")
async def extract_text(files: list[UploadFile] = File(...)):
    if not files:
        raise HTTPException(status_code=400, detail="No file uploaded.")
    
    file = files[0]
    temp_path = TEMP_DIR / file.filename
    try:
        with open(temp_path, "wb") as buffer:
            shutil.copyfileobj(file.file, buffer)
            
        text_content = ""
        with pdfplumber.open(temp_path) as pdf:
            for page in pdf.pages:
                text_content += page.extract_text() + "\n\n"
                
        return Response(
            content=text_content,
            media_type="text/plain",
            headers={"Content-Disposition": "attachment; filename=extracted_text.txt"}
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
    finally:
        try:
            os.remove(temp_path)
        except:
            pass

# Mount static files at the end to not shadow API routes
app.mount("/static", StaticFiles(directory=FRONTEND_DIR), name="static")

if __name__ == "__main__":
    uvicorn.run("main:app", host="127.0.0.1", port=8000, reload=True)
