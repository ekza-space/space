#!/bin/bash

# Define the directory to search in
search_directory="./node_modules/"

# Define the string to search for
search_string="KFOmCnqEu92Fr1Mu4mxM.woff"

# Use grep to search for the string in all files within the directory
grep -r "$search_string" "$search_directory"
