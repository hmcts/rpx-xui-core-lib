FROM node:24.22.2-bookworm@sha256:6b9d4ea31e614e29f364bf75758458731eb1e105b80c99667438dd6b3fe262e0 AS node24
FROM mcr.microsoft.com/playwright:v1.65.1-noble@sha256:1507cbfc550a63a6b7396791ca4f00df17beb56342d2447b3f106c306f525579
# Copy the pinned Linux binary before executing Node; the image default is not our runtime contract.
COPY --from=node24 /usr/local/bin/node /usr/local/bin/node
RUN node -e "\
  if (process.version !== 'v24.22.2' || process.platform !== 'linux' || process.arch !== 'x64') \
    throw new Error('Expected Node 24.22.2 Linux x64'); \
  console.log(JSON.stringify({node:process.version,platform:process.platform,arch:process.arch}));"
WORKDIR /work
RUN chown pwuser:pwuser /work
USER pwuser
