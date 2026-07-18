import os
import re

def split_workflow():
    workflow_md_path = r"c:\Users\thais\OneDrive\Desktop\OneDrive\Desktop\Code\Web Dashboard\docs\workflow.md"
    workflow_dir = r"c:\Users\thais\OneDrive\Desktop\OneDrive\Desktop\Code\Web Dashboard\workflow"
    
    if not os.path.exists(workflow_md_path):
        print(f"Error: {workflow_md_path} does not exist.")
        return

    with open(workflow_md_path, 'r', encoding='utf-8') as f:
        content = f.read()

    # We want to match sections starting with '### WP-XX' up to the next '### WP-XX' or the end of the file.
    # The headings look like: '### WP-01 · Database Schema'
    pattern = re.compile(r'(### WP-(\d+)[^\n]*\n)(.*?)(?=\n### WP-|\Z)', re.DOTALL)
    matches = pattern.findall(content)
    
    # Mapping WP number to the directory name
    # We can match by finding folders that start with the WP number
    wp_folders = os.listdir(workflow_dir)
    wp_folder_map = {}
    for folder in wp_folders:
        match = re.match(r'WP-(\d+)', folder)
        if match:
            wp_num = match.group(1)
            wp_folder_map[wp_num] = folder

    print(f"Found {len(matches)} WP sections in workflow.md")
    for heading, wp_num, section_content in matches:
        folder_name = wp_folder_map.get(wp_num)
        if not folder_name:
            print(f"Warning: No folder found for WP-{wp_num}")
            continue
        
        target_dir = os.path.join(workflow_dir, folder_name)
        os.makedirs(target_dir, exist_ok=True)
        
        readme_path = os.path.join(target_dir, "README.md")
        
        # Clean up section content: remove any trailing '---' and whitespace
        cleaned_content = section_content.strip()
        if cleaned_content.endswith("---"):
            cleaned_content = cleaned_content[:-3].strip()
            
        full_readme_content = f"# {heading.replace('###', '').strip()}\n\n{cleaned_content}\n"
        
        with open(readme_path, 'w', encoding='utf-8') as readme_file:
            readme_file.write(full_readme_content)
        
        print(f"Created {readme_path}")

if __name__ == "__main__":
    split_workflow()
