import glob
import os
import time
from datetime import datetime
from pathlib import Path

import requests
from selenium import webdriver
from selenium.webdriver.common.by import By
from selenium.webdriver.common.keys import Keys
from selenium.webdriver.support import expected_conditions as EC
from selenium.webdriver.support.ui import WebDriverWait


BASE_URL = os.environ["AUTOMATION_BASE_URL"].rstrip("/")
TOKEN = os.environ["AUTOMATION_API_TOKEN"]
LOCATION_ID = os.environ["AUTOMATION_LOCATION_ID"]
DOWNLOAD_ROOT = Path(os.environ.get("ERP_DOWNLOAD_DIR", "downloads")).resolve()


def api(method, path, **kwargs):
    headers = kwargs.pop("headers", {})
    headers["Authorization"] = f"Bearer {TOKEN}"
    response = requests.request(method, f"{BASE_URL}{path}", headers=headers, timeout=120, **kwargs)
    if not response.ok:
        detail = response.text[:1000]
        raise RuntimeError(f"{method} {path} failed with {response.status_code}: {detail}")
    return response.json()["data"]


def create_driver(download_dir):
    options = webdriver.ChromeOptions()
    options.add_argument("--headless=new")
    options.add_argument("--no-sandbox")
    options.add_argument("--disable-dev-shm-usage")
    prefs = {
        "download.default_directory": str(download_dir),
        "download.prompt_for_download": False,
        "download.directory_upgrade": True,
        "safebrowsing.enabled": True,
    }
    options.add_experimental_option("prefs", prefs)
    driver = webdriver.Chrome(options=options)
    driver.execute_cdp_cmd("Browser.setDownloadBehavior", {
        "behavior": "allow",
        "downloadPath": str(download_dir),
    })
    return driver


def login(driver, config):
    driver.get(config["erp_login_url"] or config["erp_export_url"])
    wait = WebDriverWait(driver, 30)
    wait.until(EC.presence_of_element_located((By.XPATH, "//input[@type='text' or @type='email']"))).send_keys(config["erp_username"])
    driver.find_element(By.XPATH, "//input[@type='password']").send_keys(config["erp_password"])
    driver.find_element(By.XPATH, "//button[@type='submit']").click()
    time.sleep(6)


def export_file(driver, config, file_config, download_dir, run_date):
    before = set(glob.glob(str(download_dir / "*")))
    driver.get(config["erp_export_url"])
    time.sleep(4)

    export_label = file_config["erp_export_label"]
    dropdown = driver.find_element(By.XPATH, "//div[@role='combobox'][.//label[text()='Data to export']]//input")
    dropdown.send_keys(Keys.CONTROL + "a")
    dropdown.send_keys(Keys.DELETE)
    dropdown.click()
    time.sleep(1)

    export_lower = export_label.lower()
    option_xpath = (
        "//div[contains(@class, 'v-list-item') and @role='option']"
        f"[.//div[contains(translate(text(), 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', 'abcdefghijklmnopqrstuvwxyz'), '{export_lower}')]]"
    )
    option = driver.find_element(By.XPATH, option_xpath)
    driver.execute_script("arguments[0].scrollIntoView(true); arguments[0].click();", option)
    time.sleep(1)

    set_date_field(driver, "Date From")
    set_date_field(driver, "Date To")

    export_button = driver.find_element(By.XPATH, "//button[span[contains(text(), 'Export')]]")
    driver.execute_script("arguments[0].click();", export_button)
    time.sleep(15)
    driver.refresh()
    time.sleep(5)

    first_row = driver.find_element(By.XPATH, "(//table)[1]//tbody//tr[1]")
    type_text = first_row.find_element(By.XPATH, "./td[1]").text
    if export_label.lower() not in type_text.lower():
        raise RuntimeError(f"Newest export is '{type_text}', expected '{export_label}'.")

    download_link = first_row.find_element(By.XPATH, "./td[4]//a")
    driver.execute_script("arguments[0].scrollIntoView(true); arguments[0].click();", download_link)

    deadline = time.time() + 90
    while time.time() < deadline:
        time.sleep(1)
        current = set(glob.glob(str(download_dir / "*")))
        new_files = [
            path for path in (current - before)
            if not path.endswith(".crdownload") and not path.endswith(".tmp")
        ]
        if new_files:
            return Path(new_files[0])

    raise RuntimeError(f"Download did not complete for {export_label}.")


def set_date_field(driver, label):
    field = driver.find_element(By.XPATH, f"//label[contains(text(), '{label}')]/ancestor::div[contains(@class, 'v-input')]//input")
    driver.execute_script("arguments[0].scrollIntoView(true); arguments[0].click();", field)
    time.sleep(1)
    today = driver.find_element(By.XPATH, "//button[.//span[translate(normalize-space(text()),'abcdefghijklmnopqrstuvwxyz','ABCDEFGHIJKLMNOPQRSTUVWXYZ')='TODAY']]")
    driver.execute_script("arguments[0].click();", today)
    time.sleep(0.5)
    webdriver.ActionChains(driver).send_keys(Keys.ESCAPE).perform()


def upload_file(run_id, file_config, path):
    with open(path, "rb") as handle:
        files = {"file": (path.name, handle, "text/csv")}
        data = {
            "file_key": file_config["file_key"],
            "original_file_name": path.name,
            "downloaded_at": datetime.utcnow().isoformat() + "Z",
        }
        return api("POST", f"/api/automation/runs/{run_id}/upload", files=files, data=data)


def main():
    run = None
    due = api("GET", f"/api/automation/due?location_id={LOCATION_ID}")
    if not due["due"]:
        print(f"Automation is not due. local_time={due['local_time']} due_time={due['due_time']}")
        return

    config = api("GET", f"/api/automation/worker-config?location_id={LOCATION_ID}")
    if not config.get("erp_password"):
        raise RuntimeError("ERP password is not configured in automation settings.")

    run = api("POST", "/api/automation/runs", json={
        "location_id": LOCATION_ID,
        "run_date": due["local_date"],
        "triggered_by": "github_actions_python",
    })

    download_dir = DOWNLOAD_ROOT / due["local_date"]
    download_dir.mkdir(parents=True, exist_ok=True)
    files = [file for file in config["files"] if file["enabled"] and file["required"]]
    files.sort(key=lambda item: item["run_order"])

    try:
        driver = create_driver(download_dir)
        try:
            login(driver, config)
            for file_config in files:
                path = export_file(driver, config, file_config, download_dir, due["local_date"].replace("-", ""))
                upload_file(run["id"], file_config, path)
        finally:
            driver.quit()

        api("POST", f"/api/automation/runs/{run['id']}/process")
        print(f"Automation run completed: {run['id']}")
    except Exception as exc:
        try:
            api("POST", f"/api/automation/runs/{run['id']}/fail", json={"message": str(exc)})
        except Exception as fail_exc:
            print(f"Could not mark run failed: {fail_exc}")
        raise


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        print(f"Automation worker failed: {exc}")
        raise
