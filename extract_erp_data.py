import os
import time
import glob
from datetime import datetime
from selenium import webdriver
from selenium.webdriver.common.by import By
from selenium.webdriver.common.keys import Keys
from selenium.webdriver.common.action_chains import ActionChains
from selenium.webdriver.support.ui import WebDriverWait
from selenium.webdriver.support import expected_conditions as EC
from selenium.webdriver.edge.service import Service

# 1. Setup the Local Subfolder Target
DOWNLOAD_DIR = os.path.join(os.getcwd(), "source_data", "raw_erp_data")

if not os.path.exists(DOWNLOAD_DIR):
    os.makedirs(DOWNLOAD_DIR)
    print(f"[INFO] Created destination subfolder at: {DOWNLOAD_DIR}")

# Edge's default downloads folders (check both local and OneDrive)
EDGE_DOWNLOAD_DIRS = [
    os.path.join(os.path.expanduser("~"), "Downloads"),
    os.path.join(os.path.expanduser("~"), "OneDrive", "Downloads"),
    os.path.join(os.path.expanduser("~"), "OneDrive", "Desktop"),
]
EDGE_DOWNLOAD_DIRS = [d for d in EDGE_DOWNLOAD_DIRS if os.path.exists(d)]
print(f"[INFO] Watching for downloads in: {EDGE_DOWNLOAD_DIRS}")

# 2. Configure Microsoft Edge Options for Automatic Downloads
edge_options = webdriver.EdgeOptions()
# Edge preferences often require forward slashes in paths on Windows
prefs = {
    "download.default_directory": DOWNLOAD_DIR.replace('\\', '/'),
    "download.prompt_for_download": False,
    "download.directory_upgrade": True,
    "safebrowsing.enabled": True,
    "profile.default_content_settings.popups": 0,
    "profile.default_content_setting_values.automatic_downloads": 1
}
edge_options.add_experimental_option("prefs", prefs)

# Initialize the Microsoft Edge Driver
driver = webdriver.Edge(options=edge_options)

# Use Chrome DevTools Protocol to force downloads to DOWNLOAD_DIR
# This overrides Edge's default download bar and saves files directly to the target folder
driver.execute_cdp_cmd("Browser.setDownloadBehavior", {
    "behavior": "allow",
    "downloadPath": DOWNLOAD_DIR
})

try:
    # 3. Navigate to MedicalMet Portal & Authenticate
    print("[INFO] Navigating to MedicalMet Portal via Microsoft Edge...")
    driver.get("https://app.medicalmet.com/") 
    time.sleep(4) 

    print("[INFO] Entering credentials...")
    driver.find_element(By.XPATH, "//input[@type='text' or @type='email']").send_keys("anthonyjfa@gmail.com") 
    driver.find_element(By.XPATH, "//input[@type='password']").send_keys("Med2024&")
    
    print("[INFO] Clicking Login...")
    driver.find_element(By.XPATH, "//button[@type='submit']").click()

    print("[INFO] Waiting for authentication handshake to complete safely...")
    time.sleep(6) 

    print("[INFO] Redirecting directly to the Data Exports URL...")
    driver.get("https://app.medicalmet.com/hq/settings/data-and-docs/data-exports")
    time.sleep(5) 

    today_date = datetime.today().strftime('%Y%m%d')
    print(f"[INFO] Targeting export date for today: {today_date}")

    target_exports = ["Invoices", "Patients", "Invoice Items"]

    # 4. Loop through each export type sequentially
    for export_type in target_exports:
        print(f"[INFO] Starting Extraction for: {export_type}")
        
        # Navigate to exports page fresh each iteration to reset form state
        driver.get("https://app.medicalmet.com/hq/settings/data-and-docs/data-exports")
        time.sleep(4)
        
        print(f"[INFO] Selecting export type: {export_type}...")
        try:
            # Click the Data to export dropdown
            dropdown = driver.find_element(By.XPATH, "//div[@role='combobox'][.//label[text()='Data to export']]//input")
            # Clear it just in case, though page reload makes it fresh
            dropdown.send_keys(Keys.CONTROL + "a")
            dropdown.send_keys(Keys.DELETE)
            dropdown.click()
            time.sleep(1)
            
            # Find the correct option in the dropdown list (case-insensitive match)
            export_lower = export_type.lower()
            option_xpath = f"//div[contains(@class, 'v-list-item') and @role='option'][.//div[contains(translate(text(), 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', 'abcdefghijklmnopqrstuvwxyz'), '{export_lower}')]]"
            
            option_element = driver.find_element(By.XPATH, option_xpath)
            # Scroll to make sure it's clickable
            driver.execute_script("arguments[0].scrollIntoView(true);", option_element)
            time.sleep(1)
            option_element.click()
            time.sleep(1)
        except Exception as sel_err:
            print(f"[ERROR] Failed to select export type {export_type}: {sel_err}")
            continue # Skip to next export if selection fails

        print("[INFO] Populating date fields...")
        try:
            today_day = str(datetime.today().day)  # e.g. "18"
            expected_date_display = datetime.today().strftime('%d/%m/%Y')  # e.g. "18/05/2026"
            start_date_field = driver.find_element(By.XPATH, "//label[contains(text(), 'Date From')]/ancestor::div[contains(@class, 'v-input')]//input")
            end_date_field = driver.find_element(By.XPATH, "//label[contains(text(), 'Date To')]/ancestor::div[contains(@class, 'v-input')]//input")
            
            def click_date_picker(field, label):
                """Open date picker dialog and select today's date."""
                driver.execute_script("arguments[0].scrollIntoView(true);", field)
                time.sleep(0.5)
                ActionChains(driver).move_to_element(field).click().perform()
                # Wait for the Vuetify dialog to appear
                try:
                    WebDriverWait(driver, 5).until(
                        EC.visibility_of_element_located((By.CSS_SELECTOR, ".v-dialog--active .v-date-picker-table"))
                    )
                except Exception:
                    time.sleep(2)
                time.sleep(0.3)
                # Try clicking "TODAY" button at the bottom of the dialog
                try:
                    today_btn = driver.find_element(By.XPATH,
                        "//div[contains(@class,'v-dialog--active')]"
                        "//button[.//span[translate(normalize-space(text()),'abcdefghijklmnopqrstuvwxyz','ABCDEFGHIJKLMNOPQRSTUVWXYZ')='TODAY']]"
                    )
                    ActionChains(driver).move_to_element(today_btn).click().perform()
                    print(f"[INFO] {label}: Clicked TODAY button.")
                except Exception:
                    # Fallback: click the exact day cell
                    day_btn = driver.find_element(By.XPATH,
                        f"//div[contains(@class,'v-dialog--active')]"
                        f"//div[contains(@class,'v-date-picker-table')]"
                        f"//button[not(contains(@class,'v-btn--disabled'))]"
                        f"//div[normalize-space(text())='{today_day}']"
                        f"/ancestor::button"
                    )
                    ActionChains(driver).move_to_element(day_btn).click().perform()
                    print(f"[INFO] {label}: Clicked day {today_day}.")
                time.sleep(0.5)
                # Close dialog with ESC and wait for it to close
                webdriver.ActionChains(driver).send_keys(Keys.ESCAPE).perform()
                try:
                    WebDriverWait(driver, 3).until(
                        EC.invisibility_of_element_located((By.CSS_SELECTOR, ".v-dialog--active"))
                    )
                except Exception:
                    pass
                time.sleep(0.5)

            click_date_picker(start_date_field, "Date From")
            click_date_picker(end_date_field, "Date To")
            
            # --- Verify both dates match today before proceeding ---
            actual_from = start_date_field.get_attribute("value")
            actual_to = end_date_field.get_attribute("value")
            print(f"[INFO] Date verification: From='{actual_from}', To='{actual_to}', Expected='{expected_date_display}'")
            
            if actual_from != expected_date_display or actual_to != expected_date_display:
                print(f"[ERROR] Date mismatch! From='{actual_from}', To='{actual_to}'. Skipping {export_type}.")
                continue
            else:
                print("[INFO] Date verification passed. Proceeding to export.")
        except Exception as date_err:
            print(f"[WARNING] Date field selection failed: {date_err}")
            continue

        print("[INFO] Locating the Export button...")
        export_button = driver.find_element(By.XPATH, "//button[span[contains(text(), 'Export')]]")
        
        print("[INFO] Clicking Export button via JS...")
        driver.execute_script("arguments[0].click();", export_button)

        print("[INFO] Waiting 15 seconds for the export to process on the server...")
        time.sleep(15) 
        
        print("[INFO] Reloading the page to fetch the generated file link...")
        driver.refresh()
        time.sleep(5)

        print("[INFO] Validating the newly generated export in the table...")
        try:
            first_row = driver.find_element(By.XPATH, "(//table)[1]//tbody//tr[1]")
            type_col_text = first_row.find_element(By.XPATH, "./td[1]").text
            date_col_text = first_row.find_element(By.XPATH, "./td[2]").text
            
            # Format today's date to match the table format (e.g., "18 May 2026" or "5 May 2026")
            expected_date = datetime.today().strftime('%d %b %Y')
            expected_date_no_zero = expected_date[1:] if expected_date.startswith("0") else expected_date
            
            # Validation Step
            if export_type not in type_col_text:
                print(f"[ERROR] Validation Failed: Expected Type '{export_type}', but found '{type_col_text}'")
                continue
                
            if expected_date not in date_col_text and expected_date_no_zero not in date_col_text:
                print(f"[ERROR] Validation Failed: Expected Date '{expected_date}' in '{date_col_text}'")
                continue
                
            print(f"[INFO] Validation Passed: Found {type_col_text} for {date_col_text}")
            
            # Download Step
            download_link = first_row.find_element(By.XPATH, "./td[4]//a")
            # The download link in MedicalMet has no href, it triggers a Vue method on click. 
            # We use execute_script to click it to bypass any potential overlays.
            driver.execute_script("arguments[0].scrollIntoView(true); arguments[0].click();", download_link)
            print(f"[INFO] Waiting for {export_type} file to appear in {DOWNLOAD_DIR}...")
            # Poll DOWNLOAD_DIR for new completed files (CDP directs download here)
            before_files = set(glob.glob(os.path.join(DOWNLOAD_DIR, "*")))
            deadline = time.time() + 60
            downloaded = False
            while time.time() < deadline:
                time.sleep(1)
                current_files = set(glob.glob(os.path.join(DOWNLOAD_DIR, "*")))
                new_files = [
                    f for f in (current_files - before_files)
                    if not f.endswith(".crdownload") and not f.endswith(".tmp")
                ]
                if new_files:
                    for f in new_files:
                        ext = os.path.splitext(f)[1]  # preserve original extension (.csv, .zip)
                        export_file_prefix = export_type.lower().replace(" ", "_")
                        new_name = f"{export_file_prefix}_{today_date}{ext}"
                        new_path = os.path.join(DOWNLOAD_DIR, new_name)
                        os.replace(f, new_path)
                        print(f"[INFO] File saved and renamed: {new_name}")
                    downloaded = True
                    break
            if not downloaded:
                print(f"[WARNING] File for {export_type} not detected in {DOWNLOAD_DIR} within timeout.")
        except Exception as e:
            print(f"[ERROR] Failed to validate or click the download link for {export_type}: {e}")

    print(f"[SUCCESS] Extraction pipeline complete. All target files stored in: {DOWNLOAD_DIR}")

except Exception as e:
    print(f"[ERROR] MedicalMet extraction pipeline failed: {e}")

finally:
    print("[INFO] Closing Microsoft Edge session.")
    driver.quit()
